import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { abrir, firmar, sellar, verificar } from "./secret";

// OAuth 2.1 para clientes MCP (registro dinámico + código con PKCE). El client_id ES el registro firmado: no se guarda nada.
// El registro es abierto, así que no da ningún permiso por sí solo: manda la persona en la pantalla de autorización, que ve
// el nombre y el destino. Por eso las redirecciones se limitan a los asistentes conocidos o a un puerto local.
export type ClienteOAuth = { name: string; redirectUris: string[] };

const HOSTS_HTTPS = ["claude.ai", "claude.com", "chatgpt.com", "chat.openai.com", "vscode.dev", "insiders.vscode.dev"];
const ESQUEMAS_APP = ["cursor:", "vscode:", "vscode-insiders:", "windsurf:"];
const LOCALES = ["localhost", "127.0.0.1", "[::1]"];
const MAX_URIS = 5;
export const CODIGO_TTL_MS = 60_000;
const B64URL = /^[A-Za-z0-9_-]{43,128}$/;

export function redireccionValida(u: unknown): u is string {
  if (typeof u !== "string" || u.length > 400) return false;
  let url: URL;
  try { url = new URL(u); } catch { return false; }
  if (url.hash || url.username || url.password) return false;
  if (ESQUEMAS_APP.includes(url.protocol)) return true;
  if (LOCALES.includes(url.hostname)) return url.protocol === "http:" || url.protocol === "https:";
  return url.protocol === "https:" && HOSTS_HTTPS.includes(url.hostname);
}

export function registrarCliente(body: unknown): { ok: true; respuesta: Record<string, unknown> } | { ok: false; error: "invalid_redirect_uri" } {
  const b = (body && typeof body === "object" ? body : {}) as { client_name?: unknown; redirect_uris?: unknown };
  if (!Array.isArray(b.redirect_uris) || b.redirect_uris.length === 0 || b.redirect_uris.length > MAX_URIS || !b.redirect_uris.every(redireccionValida)) return { ok: false, error: "invalid_redirect_uri" };
  const redirectUris = [...new Set(b.redirect_uris as string[])];
  // El nombre se le muestra a la persona: texto corto, sin caracteres de control ni de dirección de texto.
  const name = (typeof b.client_name === "string" ? b.client_name : "").replace(/[\u0000-\u001f\u007f<>\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, "").trim().slice(0, 60) || "Agente de IA";
  return {
    ok: true,
    respuesta: {
      client_id: `cmcpc_${firmar("cliente", { n: name, r: redirectUris })}`, client_name: name, redirect_uris: redirectUris,
      grant_types: ["authorization_code"], response_types: ["code"], token_endpoint_auth_method: "none",
    },
  };
}

export function leerCliente(clientId: unknown): ClienteOAuth | null {
  if (typeof clientId !== "string" || !clientId.startsWith("cmcpc_")) return null;
  const p = verificar<{ n?: unknown; r?: unknown }>("cliente", clientId.slice(6));
  if (!p || typeof p.n !== "string" || !Array.isArray(p.r) || !p.r.every(redireccionValida)) return null;
  return { name: p.n, redirectUris: p.r as string[] };
}

const huella = (id: string) => createHash("sha256").update(id).digest("base64url").slice(0, 22);
export const recursoDe = (origen: string) => `${origen}/api/mcp`;

export type PedidoAuth = { clientId: string; cliente: ClienteOAuth; redirectUri: string; codeChallenge: string; state: string | null };

/** Valida el pedido de autorización (PKCE S256). Con cliente o redirección inválidos nunca se redirige. */
export function validarPedido(q: Record<string, string | undefined>, origen: string): { ok: true; pedido: PedidoAuth } | { ok: false; error: string } {
  const cliente = leerCliente(q.client_id);
  if (!cliente || !q.client_id) return { ok: false, error: "El cliente que pide la conexión no es válido." };
  if (!q.redirect_uri || !cliente.redirectUris.includes(q.redirect_uri)) return { ok: false, error: "La dirección de retorno no coincide con la registrada." };
  if (q.response_type !== "code") return { ok: false, error: "Tipo de respuesta no soportado." };
  if (q.code_challenge_method !== "S256" || !q.code_challenge || !B64URL.test(q.code_challenge)) return { ok: false, error: "Falta la verificación PKCE (S256)." };
  if (q.resource && q.resource !== recursoDe(origen)) return { ok: false, error: "El recurso pedido no es este servidor." };
  const state = q.state && q.state.length <= 512 ? q.state : null;
  if (q.state && !state) return { ok: false, error: "El parámetro state es demasiado largo." };
  return { ok: true, pedido: { clientId: q.client_id, cliente, redirectUri: q.redirect_uri, codeChallenge: q.code_challenge, state } };
}

export const tokenNuevo = () => `cmcp_${randomBytes(32).toString("hex")}`;
export const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");

type CodigoPayload = { tok: string; cid: string; ch: string; ru: string; ci: string; res: string; exp: number };

/** Código de un solo uso. Va CIFRADO porque lleva el token del agente: solo se abre con PKCE en el endpoint de canje. */
export function emitirCodigo(a: { token: string; conexionId: string; pedido: PedidoAuth; origen: string; ahora?: number }): string {
  const p: CodigoPayload = { tok: a.token, cid: a.conexionId, ch: a.pedido.codeChallenge, ru: a.pedido.redirectUri, ci: huella(a.pedido.clientId), res: recursoDe(a.origen), exp: (a.ahora ?? Date.now()) + CODIGO_TTL_MS };
  return sellar("codigo", p);
}

export function canjearCodigo(f: Record<string, string | undefined>, origen: string, ahora = Date.now()): { ok: true; token: string } | { ok: false; error: "invalid_grant" | "invalid_request" | "invalid_target" } {
  if (!f.code || !f.code_verifier || !f.redirect_uri || !f.client_id) return { ok: false, error: "invalid_request" };
  const p = abrir<CodigoPayload>("codigo", f.code);
  if (!p || typeof p.exp !== "number" || p.exp < ahora) return { ok: false, error: "invalid_grant" };
  if (p.ci !== huella(f.client_id) || p.ru !== f.redirect_uri || !B64URL.test(f.code_verifier)) return { ok: false, error: "invalid_grant" };
  const got = createHash("sha256").update(f.code_verifier).digest();
  const want = Buffer.from(p.ch, "base64url");
  if (got.length !== want.length || !timingSafeEqual(got, want)) return { ok: false, error: "invalid_grant" };
  if ((f.resource && f.resource !== p.res) || p.res !== recursoDe(origen)) return { ok: false, error: "invalid_target" };
  return { ok: true, token: p.tok };
}
