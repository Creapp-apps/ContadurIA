"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getContext } from "@/lib/auth";
import { FIJOS_PROVEEDOR, normalizarGrupo, parseOpciones } from "@/lib/campos";
import { cuitValido, formatoCuit } from "@/lib/proveedor-schema";
import { telefonoValido } from "@/lib/validaciones";

export type Res = { ok: true } | { ok: false; error: string };
const sinPermiso = { ok: false, error: "Solo los administradores pueden cambiar la configuración." } as const;

export async function agregarMiembro(email: string, rol: string): Promise<Res> {
  const ctx = await getContext();
  if (!["owner", "admin"].includes(ctx.rol)) return sinPermiso;
  const e = z.email("Ese email no parece válido.").safeParse(email.trim());
  if (!e.success) return { ok: false, error: e.error.issues[0].message };
  const { error } = await ctx.supabase.rpc("agregar_miembro", { p_org: ctx.orgId, p_email: e.data, p_rol: rol });
  if (error) return { ok: false, error: error.message.length < 140 ? error.message : "No pudimos agregar al miembro." };
  revalidatePath("/configuracion", "layout");
  return { ok: true };
}

export async function quitarMiembro(userId: string): Promise<Res> {
  const ctx = await getContext();
  if (!["owner", "admin"].includes(ctx.rol)) return sinPermiso;
  if (userId === ctx.user.id) return { ok: false, error: "No podés quitarte a vos mismo." };
  const { error, count } = await ctx.supabase.from("memberships").delete({ count: "exact" }).eq("org_id", ctx.orgId).eq("user_id", userId).neq("rol", "owner");
  if (error || !count) return { ok: false, error: "No pudimos quitar al miembro (el dueño no se puede quitar)." };
  revalidatePath("/configuracion", "layout");
  return { ok: true };
}

const campo = z.object({
  etiqueta: z.string().trim().min(1, "Poné un nombre al campo.").max(60, "El nombre es muy largo."),
  tipo_dato: z.enum(["texto", "entero", "decimal", "fecha", "booleano", "lista"]),
  obligatorio: z.boolean(),
  grupo: z.string().nullable().optional(),
  opciones: z.array(z.string()).optional(),
});
const claveDe = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").replace(/^(\d)/, "c_$1");

function validarOpciones(tipo: string, opciones: string[] | undefined): { ok: true; opciones: string[] } | { ok: false; error: string } {
  if (tipo !== "lista") return { ok: true, opciones: [] };
  const o = parseOpciones((opciones ?? []).join("\n"));
  if (o.length < 2) return { ok: false, error: "Una lista necesita al menos dos opciones." };
  if (o.length > 40) return { ok: false, error: "Una lista admite hasta 40 opciones." };
  return { ok: true, opciones: o };
}

const refrescar = () => { revalidatePath("/configuracion", "layout"); revalidatePath("/proveedores"); };

export async function crearCampo(payload: unknown): Promise<Res> {
  const ctx = await getContext();
  if (!["owner", "admin"].includes(ctx.rol)) return sinPermiso;
  const p = campo.safeParse(payload);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const clave = claveDe(p.data.etiqueta);
  if (!clave) return { ok: false, error: "El nombre debe tener letras o números." };
  const o = validarOpciones(p.data.tipo_dato, p.data.opciones);
  if (!o.ok) return o;
  const { data: ultimo } = await ctx.supabase.from("campos_personalizados").select("orden").eq("entidad", "proveedor").order("orden", { ascending: false }).limit(1);
  const { error } = await ctx.supabase.from("campos_personalizados").insert({
    etiqueta: p.data.etiqueta, tipo_dato: p.data.tipo_dato, obligatorio: p.data.obligatorio, entidad: "proveedor", clave, org_id: ctx.orgId,
    grupo: normalizarGrupo(p.data.grupo), opciones: o.opciones, orden: (ultimo?.[0]?.orden ?? 0) + 1,
  });
  if (error) return { ok: false, error: error.code === "23505" ? "Ya existe un campo con ese nombre." : "No pudimos crear el campo." };
  refrescar();
  return { ok: true };
}

// El tipo no se puede cambiar: los datos ya guardados dejarían de coincidir.
export async function actualizarCampo(id: string, payload: unknown): Promise<Res> {
  const ctx = await getContext();
  if (!["owner", "admin"].includes(ctx.rol)) return sinPermiso;
  const p = campo.omit({ tipo_dato: true }).safeParse(payload);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const { data: actual } = await ctx.supabase.from("campos_personalizados").select("tipo_dato").eq("id", id).single();
  if (!actual) return { ok: false, error: "El campo ya no existe." };
  const o = validarOpciones(actual.tipo_dato, p.data.opciones);
  if (!o.ok) return o;
  const { error } = await ctx.supabase.from("campos_personalizados").update({
    etiqueta: p.data.etiqueta, obligatorio: p.data.obligatorio, grupo: normalizarGrupo(p.data.grupo), ...(actual.tipo_dato === "lista" ? { opciones: o.opciones } : {}),
  }).eq("id", id);
  if (error) return { ok: false, error: "No pudimos guardar los cambios." };
  refrescar();
  return { ok: true };
}

export async function alternarCampo(id: string, activo: boolean): Promise<Res> {
  const ctx = await getContext();
  if (!["owner", "admin"].includes(ctx.rol)) return sinPermiso;
  const { error } = await ctx.supabase.from("campos_personalizados").update({ activo }).eq("id", id);
  if (error) return { ok: false, error: "No pudimos actualizar el campo." };
  refrescar();
  return { ok: true };
}

export async function eliminarCampo(id: string): Promise<Res> {
  const ctx = await getContext();
  if (!["owner", "admin"].includes(ctx.rol)) return sinPermiso;
  const { error } = await ctx.supabase.rpc("eliminar_campo", { p_id: id });
  if (error) return { ok: false, error: error.message.length < 140 ? error.message : "No pudimos quitar el campo." };
  refrescar();
  return { ok: true };
}

export async function reordenarCampos(ids: string[]): Promise<Res> {
  const ctx = await getContext();
  if (!["owner", "admin"].includes(ctx.rol)) return sinPermiso;
  if (!ids.every((i) => z.uuid().safeParse(i).success)) return { ok: false, error: "Orden inválido." };
  const { error } = await ctx.supabase.rpc("reordenar_campos", { p_ids: ids });
  if (error) return { ok: false, error: "No pudimos guardar el orden." };
  refrescar();
  return { ok: true };
}

// Campos del sistema: se pueden renombrar y ocultar (menos el nombre del proveedor).
export async function configurarFijo(clave: string, etiqueta: string | null, oculto: boolean): Promise<Res> {
  const ctx = await getContext();
  if (!["owner", "admin"].includes(ctx.rol)) return sinPermiso;
  const def = FIJOS_PROVEEDOR.find((f) => f.clave === clave);
  if (!def) return { ok: false, error: "Ese campo no existe." };
  if (oculto && !def.ocultable) return { ok: false, error: "Ese campo es imprescindible y no se puede ocultar." };
  const e = (etiqueta ?? "").trim().slice(0, 60);
  const { error } = await ctx.supabase.from("campos_fijos_config").upsert(
    { org_id: ctx.orgId, entidad: "proveedor", clave, etiqueta: !e || e === def.etiqueta ? null : e, oculto },
    { onConflict: "org_id,entidad,clave" },
  );
  if (error) return { ok: false, error: "No pudimos guardar el cambio." };
  refrescar();
  return { ok: true };
}

const empresaSchema = z.object({
  nombre: z.string().trim().min(1, "Poné el nombre de la empresa.").max(80, "El nombre es muy largo."),
  prefijo_codigo: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{2,6}$/, "Las iniciales van de 2 a 6 letras o números, sin espacios."),
  razon_social: z.string().trim().max(120).transform((v) => v || null),
  cuit: z.string().trim().transform((v) => v || null).refine((v) => v === null || cuitValido(v), "El CUIT no es válido.").transform((v) => (v ? formatoCuit(v) : null)),
  condicion_iva: z.enum(["responsable_inscripto", "monotributo", "exento", "consumidor_final", ""]).transform((v) => v || null),
  domicilio: z.string().trim().max(160).transform((v) => v || null),
  telefono: z.string().trim().transform((v) => v || null).refine((v) => v === null || telefonoValido(v), "Un teléfono tiene entre 8 y 13 dígitos, con código de área."),
});

export async function guardarEmpresa(payload: unknown): Promise<Res> {
  const ctx = await getContext();
  if (!["owner", "admin"].includes(ctx.rol)) return sinPermiso;
  const p = empresaSchema.safeParse(payload);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const { error } = await ctx.supabase.from("organizations").update(p.data).eq("id", ctx.orgId);
  if (error) return { ok: false, error: "No pudimos guardar los datos de la empresa." };
  revalidatePath("/", "layout");
  return { ok: true };
}
