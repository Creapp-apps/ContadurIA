"use server";
import { revalidatePath } from "next/cache";
import { getContext } from "@/lib/auth";
import { leerArchivo, normalizarValores } from "@/lib/importar-proveedores";
import { proveedorSchema } from "@/lib/proveedor-schema";

const CAMPOS = Object.keys(proveedorSchema.shape);
const MAX_BYTES = 5 * 1024 * 1024, MAX_FILAS = 2500;
const clave = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const soloDigitos = (s: string) => s.replace(/\D/g, "");

export type FilaAnalizada = { fila: number; datos: Record<string, string>; nombre: string; cuit: string; errores: string[]; duplicado: string | null };
export type Analisis = { ok: true; filas: FilaAnalizada[] } | { ok: false; error: string };
export type Importacion = { ok: true; creados: number; omitidos: number } | { ok: false; error: string };

function validar(datos: Record<string, string>) {
  const completo = Object.fromEntries(CAMPOS.map((k) => [k, datos[k] ?? ""]));
  return proveedorSchema.safeParse(completo);
}

export async function analizarImportacion(fd: FormData): Promise<Analisis> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return { ok: false, error: "Tu rol solo permite ver los datos." };
  const archivo = fd.get("archivo");
  if (!(archivo instanceof File) || archivo.size === 0) return { ok: false, error: "Elegí un archivo." };
  if (!/\.(xlsx|xlsm|csv)$/i.test(archivo.name)) return { ok: false, error: "El archivo tiene que ser .xlsx, .xlsm o .csv." };
  if (archivo.size > MAX_BYTES) return { ok: false, error: "El archivo pesa más de 5 MB." };

  let crudas;
  try { crudas = await leerArchivo(archivo.name, Buffer.from(await archivo.arrayBuffer())); }
  catch (e) { return { ok: false, error: e instanceof Error && e.message.length < 200 ? e.message : "No pudimos leer el archivo." }; }
  if (crudas.length === 0) return { ok: false, error: "No encontré proveedores con nombre en el archivo." };
  if (crudas.length > MAX_FILAS) return { ok: false, error: `El archivo tiene más de ${MAX_FILAS} filas.` };

  const { data: existentes } = await ctx.supabase.from("proveedores").select("nombre, cuit");
  const nombres = new Set((existentes ?? []).map((p) => clave(p.nombre)));
  const cuits = new Set((existentes ?? []).map((p) => soloDigitos(p.cuit ?? "")).filter(Boolean));

  const enArchivo = new Set<string>();
  const filas: FilaAnalizada[] = [];
  for (const c of crudas) {
    const datos = normalizarValores(c.datos);
    const r = validar(datos);
    const errores = r.success ? [] : [...new Set(r.error.issues.map((i) => i.message))];
    const k = clave(datos.nombre), cu = soloDigitos(datos.cuit ?? "");
    let duplicado: string | null = null;
    const repetidoAca = enArchivo.has("n:" + k) || (cu !== "" && enArchivo.has("c:" + cu));
    if (repetidoAca) duplicado = "Está repetido en el archivo.";
    else if (nombres.has(k)) duplicado = "Ya existe un proveedor con ese nombre.";
    else if (cu && cuits.has(cu)) duplicado = "Ya existe un proveedor con ese CUIT.";
    if (!errores.length && !duplicado) { enArchivo.add("n:" + k); if (cu) enArchivo.add("c:" + cu); }
    filas.push({ fila: c.fila, datos, nombre: datos.nombre, cuit: datos.cuit ?? "", errores, duplicado });
  }
  return { ok: true, filas };
}

export async function confirmarImportacion(filas: { fila: number; datos: Record<string, string> }[]): Promise<Importacion> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return { ok: false, error: "Tu rol solo permite ver los datos." };
  if (!Array.isArray(filas) || filas.length === 0) return { ok: false, error: "No hay filas para importar." };
  if (filas.length > MAX_FILAS) return { ok: false, error: `Son más de ${MAX_FILAS} filas.` };

  const { data: existentes } = await ctx.supabase.from("proveedores").select("nombre, cuit");
  const nombres = new Set((existentes ?? []).map((p) => clave(p.nombre)));
  const cuits = new Set((existentes ?? []).map((p) => soloDigitos(p.cuit ?? "")).filter(Boolean));

  const listas: (NonNullable<ReturnType<typeof validar>["data"]> & { estado: "activo" | "inactivo"; org_id: string })[] = [];
  let omitidos = 0;
  for (const f of filas) {
    const datos = normalizarValores(f.datos ?? {});
    const r = validar(datos);
    const k = clave(datos.nombre ?? ""), cu = soloDigitos(datos.cuit ?? "");
    if (!r.success || nombres.has(k) || (cu && cuits.has(cu))) { omitidos++; continue; }
    nombres.add(k); if (cu) cuits.add(cu);
    listas.push({ ...r.data, estado: datos.estado === "inactivo" ? "inactivo" : "activo", org_id: ctx.orgId });
  }
  for (let i = 0; i < listas.length; i += 200) {
    const { error } = await ctx.supabase.from("proveedores").insert(listas.slice(i, i + 200));
    if (error) {
      revalidatePath("/proveedores");
      return { ok: false, error: `Se importaron ${i} proveedores y falló el resto. Volvé a subir el archivo: los ya cargados se detectan como existentes.` };
    }
  }
  revalidatePath("/proveedores");
  return { ok: true, creados: listas.length, omitidos };
}
