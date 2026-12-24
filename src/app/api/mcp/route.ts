import { CORS, ipDe, json, origenDe } from "@/lib/mcp/http";
import { manejar, tokenValido } from "@/lib/mcp/rpc";
import { opciones } from "@/lib/mcp/metadata";

export const OPTIONS = opciones;
export const maxDuration = 30;

const noAutorizado = (req: Request, descripcion?: string) =>
  json({ jsonrpc: "2.0", id: null, error: { code: -32001, message: descripcion ?? "No autorizado." } }, {
    status: 401,
    headers: { "WWW-Authenticate": `Bearer resource_metadata="${origenDe(req)}/.well-known/oauth-protected-resource/api/mcp"` },
  });

// Servidor MCP (transporte HTTP, sin sesión): un pedido JSON-RPC por POST, autenticado con el token de la conexión.
export async function POST(req: Request) {
  const token = /^Bearer\s+(\S+)$/i.exec(req.headers.get("authorization") ?? "")?.[1];
  if (!token || !token.startsWith("cmcp_")) return noAutorizado(req);
  const v = await tokenValido(token);
  if (!v.valido) {
    return v.motivo === "mcp_apagado"
      ? json({ jsonrpc: "2.0", id: null, error: { code: -32002, message: "La empresa desactivó la conexión de agentes." } }, { status: 403 })
      : noAutorizado(req, "El token no es válido, venció o fue revocado.");
  }

  const body = await req.json().catch(() => null);
  if (body === null) return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "JSON inválido." } }, { status: 400 });
  const ctx = { token, ip: ipDe(req), cliente: req.headers.get("user-agent")?.slice(0, 80) ?? null };

  if (Array.isArray(body)) {
    if (body.length === 0 || body.length > 20) return json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Lote inválido." } }, { status: 400 });
    const rs = (await Promise.all(body.map((m) => manejar(m, ctx)))).filter((r) => r !== null);
    return rs.length ? json(rs) : new Response(null, { status: 202, headers: CORS });
  }
  const r = await manejar(body, ctx);
  return r ? json(r) : new Response(null, { status: 202, headers: CORS });
}

// Este servidor no abre flujos de eventos: el GET responde 405 como pide la especificación.
export const GET = () => new Response(null, { status: 405, headers: { Allow: "POST, OPTIONS", ...CORS } });
