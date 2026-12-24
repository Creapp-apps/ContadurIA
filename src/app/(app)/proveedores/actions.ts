"use server";
import { revalidatePath } from "next/cache";
import { getContext } from "@/lib/auth";
import { proveedorSchema } from "@/lib/proveedor-schema";

export type FormState = { ok?: boolean; errors?: Record<string, string>; message?: string };

const CAMPOS = Object.keys(proveedorSchema.shape);

export async function guardarProveedor(_: FormState, fd: FormData): Promise<FormState> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return { message: "Tu rol solo permite ver los datos." };

  const raw = Object.fromEntries(CAMPOS.map((k) => [k, String(fd.get(k) ?? "")]));
  const parsed = proveedorSchema.safeParse(raw);
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const i of parsed.error.issues) errors[String(i.path[0])] ??= i.message;
    return { errors, message: "Revisá los campos marcados." };
  }

  // Campos propios definidos en Configuración: llegan como x_<clave> y se validan según su tipo.
  const { data: defs } = await ctx.supabase.from("campos_personalizados").select("clave, etiqueta, tipo_dato, obligatorio").eq("entidad", "proveedor").eq("activo", true);
  const extra: Record<string, string | number | boolean | null> = {};
  const errExtra: Record<string, string> = {};
  for (const d of defs ?? []) {
    const name = `x_${d.clave}`;
    if (d.tipo_dato === "booleano") { extra[d.clave] = fd.get(name) === "on"; continue; }
    const v = String(fd.get(name) ?? "").trim();
    if (!v) { if (d.obligatorio) errExtra[name] = `${d.etiqueta} es obligatorio.`; extra[d.clave] = null; continue; }
    if (d.tipo_dato === "entero" || d.tipo_dato === "decimal") {
      const n = Number(v.replace(",", "."));
      if (!Number.isFinite(n) || (d.tipo_dato === "entero" && !Number.isInteger(n))) { errExtra[name] = `${d.etiqueta} debe ser un número${d.tipo_dato === "entero" ? " entero" : ""}.`; continue; }
      extra[d.clave] = n;
    } else extra[d.clave] = v;
  }
  if (Object.keys(errExtra).length) return { errors: errExtra, message: "Revisá los campos marcados." };

  const id = String(fd.get("id") ?? "");
  const fila = { ...parsed.data, campos_extra: extra };
  const { error } = id
    ? await ctx.supabase.from("proveedores").update(fila).eq("id", id)
    : await ctx.supabase.from("proveedores").insert({ ...fila, org_id: ctx.orgId });
  if (error) return { message: "No pudimos guardar el proveedor. Probá de nuevo." };

  revalidatePath("/proveedores");
  return { ok: true };
}

export async function cambiarEstado(id: string, estado: "activo" | "inactivo") {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return;
  await ctx.supabase.from("proveedores").update({ estado }).eq("id", id);
  revalidatePath("/proveedores");
}
