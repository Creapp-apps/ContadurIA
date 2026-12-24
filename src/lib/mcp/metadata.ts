import "server-only";
import { CORS, json, origenDe } from "./http";

// Metadatos de descubrimiento OAuth (RFC 9728 y RFC 8414) que leen los clientes MCP para saber cómo autorizarse.
export function recursoProtegido(req: Request) {
  const o = origenDe(req);
  return json({ resource: `${o}/api/mcp`, authorization_servers: [o], bearer_methods_supported: ["header"], resource_name: "ContadurIA" }, { headers: { "Cache-Control": "public, max-age=300" } });
}

export function servidorAutorizacion(req: Request) {
  const o = origenDe(req);
  return json({
    issuer: o, authorization_endpoint: `${o}/mcp/autorizar`, token_endpoint: `${o}/api/mcp/oauth/token`, registration_endpoint: `${o}/api/mcp/oauth/register`,
    response_types_supported: ["code"], grant_types_supported: ["authorization_code"], code_challenge_methods_supported: ["S256"], token_endpoint_auth_methods_supported: ["none"],
  }, { headers: { "Cache-Control": "public, max-age=300" } });
}

export const opciones = () => new Response(null, { status: 204, headers: CORS });
