"use server";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { getContext } from "@/lib/auth";
import { AVISO_EMPRESA, VERSION } from "@/lib/mcp/consideraciones";

export type Res = { ok: true } | { ok: false; error: string };
const ERRORES: Record<string, string> = {
  mcp_apagado: "La función está apagada: pedile a un administrador que la active.",
  demasiadas: "Ya tenés 10 conexiones vivas. Revocá alguna antes de crear otra.",
  sin_sesion: "No pudimos identificar tu sesión. Salí y volvé a entrar.",
  sin_permiso: "No tenés permiso para hacer esto.",
  falta_aceptar: "Tenés que aceptar el aviso para activarlo.",
};
const msg = (m: string) => ERRORES[Object.keys(ERRORES).find((k) => m.includes(k)) ?? ""] ?? "No pudimos completar la acción.";

export async function configurarMcp(activo: boolean, acepto: boolean): Promise<Res> {
  const ctx = await getContext();
  if (!["owner", "admin"].includes(ctx.rol)) return { ok: false, error: ERRORES.sin_permiso };
  if (activo && !acepto) return { ok: false, error: ERRORES.falta_aceptar };
  const { error } = await ctx.supabase.rpc("mcp_configurar", { p_activo: activo, p_aviso: activo ? `${VERSION}:${AVISO_EMPRESA.length}` : "" });
  if (error) return { ok: false, error: msg(error.message) };
  revalidatePath("/configuracion/mcp");
  return { ok: true };
}

export async function crearTokenMcp(label: string, acepto: boolean): Promise<{ ok: true; token: string } | { ok: false; error: string }> {
  const ctx = await getContext();
  if (!acepto) return { ok: false, error: "Tenés que leer y aceptar las consideraciones." };
  const h = await headers();
  const { data, error } = await ctx.supabase.rpc("mcp_crear_token", {
    p_label: label.trim().slice(0, 60) || "Token personal", p_consent: VERSION,
    p_ip: h.get("x-forwarded-for")?.split(",")[0].trim() ?? "", p_ua: h.get("user-agent") ?? "",
  });
  if (error || !data) return { ok: false, error: error ? msg(error.message) : "No pudimos crear el token." };
  revalidatePath("/configuracion/mcp");
  return { ok: true, token: (data as { token: string }).token };
}

export async function revocarMcp(id: string): Promise<Res> {
  const ctx = await getContext();
  const { error } = await ctx.supabase.rpc("mcp_revocar", { p_id: id });
  if (error) return { ok: false, error: msg(error.message) };
  revalidatePath("/configuracion/mcp");
  return { ok: true };
}

export async function revocarTodasMcp(soloMias: boolean): Promise<Res> {
  const ctx = await getContext();
  const { error } = await ctx.supabase.rpc("mcp_revocar_todas", { p_solo_mias: soloMias });
  if (error) return { ok: false, error: msg(error.message) };
  revalidatePath("/configuracion/mcp");
  return { ok: true };
}
