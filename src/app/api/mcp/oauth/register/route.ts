import { json } from "@/lib/mcp/http";
import { registrarCliente } from "@/lib/mcp/oauth";
import { opciones } from "@/lib/mcp/metadata";

export const OPTIONS = opciones;

// Registro dinámico de clientes (RFC 7591). No guarda nada: el client_id es el registro firmado.
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const r = registrarCliente(body);
  if (!r.ok) return json({ error: r.error, error_description: "Las direcciones de retorno no están permitidas." }, { status: 400 });
  return json(r.respuesta, { status: 201 });
}
