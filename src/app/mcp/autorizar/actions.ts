"use server";
import { headers } from "next/headers";
import { getContext } from "@/lib/auth";
import { VERSION } from "@/lib/mcp/consideraciones";
import { origenDe } from "@/lib/mcp/http";
import { emitirCodigo, hashToken, tokenNuevo, validarPedido } from "@/lib/mcp/oauth";

type Res = { ok: true; redirectTo: string } | { ok: false; error: string };

const volver = (uri: string, params: Record<string, string | null>) => {
  const u = new URL(uri);
  for (const [k, v] of Object.entries(params)) if (v) u.searchParams.set(k, v);
  return u.toString();
};

// Se ejecuta con la sesión de la persona: solo ella puede autorizar un agente a su nombre.
export async function autorizarMcp(a: { params: Record<string, string>; version: string; acepto: boolean; rechazar: boolean }): Promise<Res> {
  const ctx = await getContext();
  const h = await headers();
  const origen = origenDe(new Request("http://x", { headers: h }));
  const v = validarPedido(a.params, origen);
  if (!v.ok) return { ok: false, error: v.error };
  const { pedido } = v;

  if (a.rechazar) return { ok: true, redirectTo: volver(pedido.redirectUri, { error: "access_denied", state: pedido.state }) };
  if (a.version !== VERSION) return { ok: false, error: "El texto de las consideraciones cambió. Recargá la página y leelo de nuevo." };
  if (!a.acepto) return { ok: false, error: "Tenés que marcar «Acepto»." };

  const token = tokenNuevo();
  const { data: id, error } = await ctx.supabase.rpc("mcp_crear_conexion", {
    p_label: pedido.cliente.name, p_client_name: pedido.cliente.name, p_token_hash: hashToken(token), p_consent: VERSION,
    p_ip: h.get("x-forwarded-for")?.split(",")[0].trim() ?? "", p_ua: h.get("user-agent") ?? "",
  });
  if (error || !id) {
    const m = error?.message ?? "";
    return { ok: false, error: m.includes("mcp_apagado") ? "La conexión de agentes está apagada en tu empresa." : m.includes("demasiadas") ? "Ya tenés 10 conexiones vivas. Revocá alguna en Configuración → Agentes IA." : "No pudimos autorizar la conexión." };
  }
  const code = emitirCodigo({ token, conexionId: id as string, pedido, origen });
  return { ok: true, redirectTo: volver(pedido.redirectUri, { code, state: pedido.state }) };
}
