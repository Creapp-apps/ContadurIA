"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getContext } from "@/lib/auth";

export type Res = { ok: true } | { ok: false; error: string };
const sinPermiso = { ok: false, error: "Solo los administradores pueden cambiar la configuración." } as const;

export async function agregarMiembro(email: string, rol: string): Promise<Res> {
  const ctx = await getContext();
  if (!["owner", "admin"].includes(ctx.rol)) return sinPermiso;
  const e = z.email("Ese email no parece válido.").safeParse(email.trim());
  if (!e.success) return { ok: false, error: e.error.issues[0].message };
  const { error } = await ctx.supabase.rpc("agregar_miembro", { p_org: ctx.orgId, p_email: e.data, p_rol: rol });
  if (error) return { ok: false, error: error.message.length < 140 ? error.message : "No pudimos agregar al miembro." };
  revalidatePath("/configuracion");
  return { ok: true };
}

export async function quitarMiembro(userId: string): Promise<Res> {
  const ctx = await getContext();
  if (!["owner", "admin"].includes(ctx.rol)) return sinPermiso;
  if (userId === ctx.user.id) return { ok: false, error: "No podés quitarte a vos mismo." };
  const { error, count } = await ctx.supabase.from("memberships").delete({ count: "exact" }).eq("org_id", ctx.orgId).eq("user_id", userId).neq("rol", "owner");
  if (error || !count) return { ok: false, error: "No pudimos quitar al miembro (el dueño no se puede quitar)." };
  revalidatePath("/configuracion");
  return { ok: true };
}

const campo = z.object({
  etiqueta: z.string().trim().min(1, "Poné un nombre al campo."),
  entidad: z.enum(["proveedor", "producto"]),
  tipo_dato: z.enum(["texto", "entero", "decimal", "fecha", "booleano"]),
  obligatorio: z.boolean(),
});
const claveDe = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").replace(/^(\d)/, "c_$1");

export async function crearCampo(payload: unknown): Promise<Res> {
  const ctx = await getContext();
  if (!["owner", "admin"].includes(ctx.rol)) return sinPermiso;
  const p = campo.safeParse(payload);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const clave = claveDe(p.data.etiqueta);
  if (!clave) return { ok: false, error: "El nombre debe tener letras o números." };
  const { count } = await ctx.supabase.from("campos_personalizados").select("id", { count: "exact", head: true }).eq("entidad", p.data.entidad);
  const { error } = await ctx.supabase.from("campos_personalizados").insert({ ...p.data, clave, org_id: ctx.orgId, orden: (count ?? 0) + 1 });
  if (error) return { ok: false, error: error.code === "23505" ? "Ya existe un campo con ese nombre." : "No pudimos crear el campo." };
  revalidatePath("/configuracion"); revalidatePath("/proveedores");
  return { ok: true };
}

export async function alternarCampo(id: string, activo: boolean): Promise<Res> {
  const ctx = await getContext();
  if (!["owner", "admin"].includes(ctx.rol)) return sinPermiso;
  const { error } = await ctx.supabase.from("campos_personalizados").update({ activo }).eq("id", id);
  if (error) return { ok: false, error: "No pudimos actualizar el campo." };
  revalidatePath("/configuracion"); revalidatePath("/proveedores");
  return { ok: true };
}
