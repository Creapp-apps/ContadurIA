"use server";
import { revalidatePath } from "next/cache";
import { getContext } from "@/lib/auth";
import { AJUSTES_POR_CONDICION, BLOQUEADOS_SIN_FACTURA, opcionesDe } from "@/lib/campos";
import { sinFacturaLegal } from "@/lib/facturas";
import { CAMPOS_PROVEEDOR as CAMPOS, proveedorSchema } from "@/lib/proveedor-schema";
import { CLAVE_VENCIMIENTOS, CONTADO, CUENTA_CORRIENTE, errorVencimientos, leerVencimientos } from "@/lib/vencimientos";

export type FormState = { ok?: boolean; id?: string; errors?: Record<string, string>; message?: string };


export async function guardarProveedor(_: FormState, fd: FormData): Promise<FormState> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return { message: "Tu rol solo permite ver los datos." };

  const raw = Object.fromEntries(CAMPOS.map((k) => [k, String(fd.get(k) ?? "")]));
  const parsed = proveedorSchema.safeParse(raw);
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const i of parsed.error.issues) errors[String(i.path[0])] ??= i.message;
    return { errors, message: "Error al guardar. Por favor revisá la información que está mal." };
  }

  // Campos propios definidos en Configuración: llegan como x_<clave> y se validan según su tipo.
  const { data: defs } = await ctx.supabase.from("campos_personalizados").select("clave, etiqueta, tipo_dato, obligatorio, opciones").eq("entidad", "proveedor").eq("activo", true);
  const extra: Record<string, string | number | boolean | null> = {};
  const errExtra: Record<string, string> = {};
  // Sin factura válida estos datos quedan sin definir, mande lo que mande el navegador.
  const sinFactura = sinFacturaLegal(parsed.data.emite);
  if (sinFactura) parsed.data.condicion_iva = null;
  for (const d of defs ?? []) {
    const name = `x_${d.clave}`;
    if (sinFactura && BLOQUEADOS_SIN_FACTURA.includes(d.clave)) { extra[d.clave] = null; continue; }
    if (d.tipo_dato === "booleano") { extra[d.clave] = fd.get(name) === "on"; continue; }
    const v = String(fd.get(name) ?? "").trim();
    if (!v) { if (d.obligatorio) errExtra[name] = `${d.etiqueta} es obligatorio.`; extra[d.clave] = null; continue; }
    if (d.tipo_dato === "lista") {
      if (!opcionesDe(d.opciones).includes(v)) { errExtra[name] = `Elegí una opción válida para ${d.etiqueta}.`; continue; }
      extra[d.clave] = v;
    } else if (d.tipo_dato === "entero" || d.tipo_dato === "decimal") {
      const n = Number(v.replace(",", "."));
      if (!Number.isFinite(n) || (d.tipo_dato === "entero" && !Number.isInteger(n))) { errExtra[name] = `${d.etiqueta} debe ser un número${d.tipo_dato === "entero" ? " entero" : ""}.`; continue; }
      extra[d.clave] = n;
    } else extra[d.clave] = v;
  }
  // Según la condición fiscal, ciertos ajustes son fijos: se fuerzan aunque el navegador mande otra cosa.
  const fijos = AJUSTES_POR_CONDICION[parsed.data.condicion_iva ?? ""] ?? {};
  for (const d of defs ?? []) {
    const fijo = fijos[d.clave];
    if (fijo && opcionesDe(d.opciones).includes(fijo.valor)) extra[d.clave] = fijo.valor;
  }
  if (Object.keys(errExtra).length) return { errors: errExtra, message: "Error al guardar. Por favor revisá la información que está mal." };

  // Con cuenta corriente se valida el reparto; el primer vencimiento es el que usa la deuda de cada pedido.
  const cuenta = parsed.data.condicion_pago === CUENTA_CORRIENTE;
  const vencimientos = cuenta ? leerVencimientos(fd.get("vencimientos")) : [];
  const errVenc = cuenta ? errorVencimientos(vencimientos) : null;
  if (errVenc) return { errors: { vencimientos: errVenc }, message: errVenc };

  // Los campos que la empresa ocultó no vienen en el formulario: se dejan como están para no borrar datos.
  const { data: cfg } = await ctx.supabase.from("campos_fijos_config").select("clave").eq("entidad", "proveedor").eq("oculto", true);
  const datos: Record<string, unknown> = { ...parsed.data };
  if (cuenta) datos.plazo_pago_dias = Math.min(...vencimientos.map((v) => v.dias));
  else if (parsed.data.condicion_pago === CONTADO) datos.plazo_pago_dias = 0;
  else delete datos.plazo_pago_dias; // Sin definir o texto cargado antes: se conserva lo que había.
  for (const c of cfg ?? []) if (c.clave !== "nombre") delete datos[c.clave];

  const id = String(fd.get("id") ?? "");
  // Se conservan los valores de campos desactivados: solo se pisan los que están activos.
  let previo: Record<string, string | number | boolean | null> = {};
  if (id) {
    const { data: actual } = await ctx.supabase.from("proveedores").select("campos_extra").eq("id", id).single();
    if (actual?.campos_extra && typeof actual.campos_extra === "object" && !Array.isArray(actual.campos_extra)) previo = actual.campos_extra as typeof previo;
  }
  const fila = { ...datos, campos_extra: { ...previo, ...extra, [CLAVE_VENCIMIENTOS]: vencimientos.length ? vencimientos : null } } as unknown as typeof parsed.data & { campos_extra: typeof extra };
  const { data: guardado, error } = id
    ? await ctx.supabase.from("proveedores").update(fila).eq("id", id).select("id").single()
    : await ctx.supabase.from("proveedores").insert({ ...fila, org_id: ctx.orgId }).select("id").single();
  if (error) return { message: "No pudimos guardar el proveedor. Probá de nuevo." };

  revalidatePath("/proveedores");
  return { ok: true, id: guardado.id };
}

export async function cambiarEstado(id: string, estado: "activo" | "inactivo") {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return;
  await ctx.supabase.from("proveedores").update({ estado }).eq("id", id);
  revalidatePath("/proveedores");
}

export async function eliminarProveedor(id: string): Promise<{ ok: boolean; message?: string }> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return { ok: false, message: "Tu rol solo permite ver los datos." };
  const { data, error } = await ctx.supabase.from("proveedores").delete().eq("id", id).select("id");
  if (error?.code === "23503") return { ok: false, message: "Este proveedor tiene pedidos, pagos o comprobantes asociados. No se puede eliminar: desactivalo para que no aparezca." };
  if (error) return { ok: false, message: "No pudimos eliminar el proveedor. Probá de nuevo." };
  // Sin error pero sin filas: la política de borrado exige rol administrador.
  if (!data?.length) return { ok: false, message: "Solo un administrador puede eliminar proveedores." };
  revalidatePath("/proveedores");
  return { ok: true };
}
