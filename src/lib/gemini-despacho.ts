import "server-only";
import { limpiarDespacho, type DatosDespacho } from "./despacho";

const MODELO = process.env.GEMINI_MODEL || "gemini-3.5-flash";

const PROMPT = `El adjunto es el comprobante de un despacho de mercadería en Argentina (guía o ticket de un transporte o correo, por ejemplo Vía Cargo, Andreani, Correo Argentino, expreso o comisionista). Puede ser una foto de un papel térmico.
Extraé SOLO lo que está escrito:
- "fecha": día en que se despachó / se recibió el envío en el transporte, en formato AAAA-MM-DD. En Argentina las fechas son día/mes/año. No uses fechas de entrega estimada ni de vencimiento.
- "bultos": cantidad de bultos, paquetes o piezas.
- "costo": importe total del envío en pesos, sin símbolo ni separador de miles, con punto decimal. No uses el valor declarado ni el seguro de la mercadería.
- "transporte": nombre de la empresa de transporte.
- "guia": número de guía, de envío o de seguimiento.
Lo que no figure o no se lea bien va en null. NUNCA lo inventes ni lo deduzcas.`;

const ESQUEMA = {
  type: "OBJECT",
  properties: { fecha: { type: "STRING", nullable: true }, bultos: { type: "NUMBER", nullable: true }, costo: { type: "NUMBER", nullable: true }, transporte: { type: "STRING", nullable: true }, guia: { type: "STRING", nullable: true } },
};

export async function leerDespacho(buf: Buffer, mime: string): Promise<DatosDespacho> {
  const key = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  if (!key) throw new Error("La lectura con IA no está configurada.");
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODELO}:generateContent`, {
    method: "POST",
    headers: { "x-goog-api-key": key, "content-type": "application/json" },
    body: JSON.stringify({ contents: [{ parts: [{ text: PROMPT }, { inlineData: { mimeType: mime, data: buf.toString("base64") } }] }], generationConfig: { responseMimeType: "application/json", responseSchema: ESQUEMA, temperature: 0 } }),
    signal: AbortSignal.timeout(55_000),
  });
  if (!r.ok) throw new Error(`La IA no pudo procesar el archivo (${r.status}).`);
  const j = await r.json();
  const texto: string = j.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";
  if (!texto) throw new Error("La IA no devolvió resultados.");
  return limpiarDespacho(JSON.parse(texto));
}
