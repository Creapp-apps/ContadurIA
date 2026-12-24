import "server-only";
import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

// Firma (HMAC) y cifrado (AES-256-GCM) sin guardar nada en la base: sirven para el registro de clientes OAuth
// y para los códigos de autorización. Cada uso deriva su propia clave del secreto MCP_SECRET.
function clave(uso: string): Buffer {
  const s = process.env.MCP_SECRET;
  if (!s || s.length < 32) throw new Error("Falta MCP_SECRET (32+ caracteres).");
  return createHmac("sha256", s).update(`contaduria-mcp:${uso}`).digest();
}

const b64 = (b: Buffer) => b.toString("base64url");

export function firmar(uso: string, payload: unknown): string {
  const cuerpo = b64(Buffer.from(JSON.stringify(payload)));
  return `${cuerpo}.${b64(createHmac("sha256", clave(`firma:${uso}`)).update(cuerpo).digest())}`;
}

export function verificar<T>(uso: string, token: string): T | null {
  const [cuerpo, firma] = token.split(".");
  if (!cuerpo || !firma) return null;
  const esperada = createHmac("sha256", clave(`firma:${uso}`)).update(cuerpo).digest();
  const dada = Buffer.from(firma, "base64url");
  if (dada.length !== esperada.length || !timingSafeEqual(dada, esperada)) return null;
  try { return JSON.parse(Buffer.from(cuerpo, "base64url").toString()) as T; } catch { return null; }
}

export function sellar(uso: string, payload: unknown): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", clave(`cifrado:${uso}`), iv);
  c.setAAD(Buffer.from(uso));
  const dato = Buffer.concat([c.update(JSON.stringify(payload)), c.final()]);
  return b64(Buffer.concat([iv, c.getAuthTag(), dato]));
}

export function abrir<T>(uso: string, sellado: string): T | null {
  try {
    const b = Buffer.from(sellado, "base64url");
    if (b.length < 29) return null;
    const d = createDecipheriv("aes-256-gcm", clave(`cifrado:${uso}`), b.subarray(0, 12));
    d.setAAD(Buffer.from(uso));
    d.setAuthTag(b.subarray(12, 28));
    return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString()) as T;
  } catch { return null; }
}
