import { json, origenDe, supabaseAnonimo } from "@/lib/mcp/http";
import { canjearCodigo } from "@/lib/mcp/oauth";
import { opciones } from "@/lib/mcp/metadata";

export const OPTIONS = opciones;

// Canje del código de autorización (PKCE S256). El código es de un solo uso: activar la conexión la consume.
export async function POST(req: Request) {
  const ct = req.headers.get("content-type") ?? "";
  const campos: Record<string, string | undefined> = {};
  if (ct.includes("application/json")) Object.assign(campos, await req.json().catch(() => ({})));
  else (await req.formData().catch(() => new FormData())).forEach((v, k) => { if (typeof v === "string") campos[k] = v; });

  if (campos.grant_type !== "authorization_code") return json({ error: "unsupported_grant_type" }, { status: 400 });
  const r = canjearCodigo(campos, origenDe(req));
  if (!r.ok) return json({ error: r.error }, { status: 400 });

  const { data } = await supabaseAnonimo().rpc("mcp_activar", { p_token: r.token });
  const a = data as { ok?: boolean; expires_in?: number } | null;
  // Si ya se canjeó antes (o venció los 2 minutos), mcp_activar devuelve ok:false: el código no sirve dos veces.
  if (!a?.ok) return json({ error: "invalid_grant" }, { status: 400 });
  return json({ access_token: r.token, token_type: "Bearer", expires_in: a.expires_in }, { headers: { Pragma: "no-cache" } });
}
