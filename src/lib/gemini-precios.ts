import "server-only";

export type FilaPrecio = { producto: string; unidad: string | null; precio: number };

const MODELO = process.env.GEMINI_MODEL || "gemini-3.5-flash";
export const MIMES_IA = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
export const MAX_BYTES_IA = 4 * 1024 * 1024; // límite del cuerpo de una función en Vercel (4,5 MB)

const PROMPT = `Sos un asistente contable argentino. Del archivo adjunto (una lista de precios de un proveedor) extraé SOLO los productos con su precio.
Reglas:
- "producto": nombre completo tal como figura (incluí marca, medida o presentación si es parte del nombre).
- "unidad": unidad o presentación si aparece (ej: "caja x12", "kg", "unidad"); si no aparece, null.
- "precio": número en pesos, sin símbolo ni separadores de miles, con punto decimal. Si hay varios precios (ej: sin IVA / con IVA / por mayor), usá el precio de lista principal sin IVA; si no se distingue, el primero.
- Ignorá encabezados, títulos, teléfonos, condiciones comerciales y totales.
- No inventes productos ni precios. Si no hay una lista de precios, devolvé una lista vacía.`;

const ESQUEMA = {
  type: "OBJECT",
  properties: {
    productos: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: { producto: { type: "STRING" }, unidad: { type: "STRING", nullable: true }, precio: { type: "NUMBER" } },
        required: ["producto", "precio"],
      },
    },
  },
  required: ["productos"],
};

/** Planillas: se pasan a texto (CSV) para que la IA las lea. */
async function planillaATexto(buf: Buffer, nombre: string): Promise<string> {
  if (/\.csv$/i.test(nombre)) return buf.toString("utf8");
  const { Workbook } = await import("exceljs");
  const wb = new Workbook();
  await wb.xlsx.load(buf as unknown as ArrayBuffer);
  const partes: string[] = [];
  wb.eachSheet((ws) => {
    partes.push(`# Hoja: ${ws.name}`);
    ws.eachRow((row) => {
      const celdas = (row.values as unknown[]).slice(1).map((v) => (v == null ? "" : typeof v === "object" && "result" in (v as object) ? String((v as { result: unknown }).result) : String(v)));
      if (celdas.some((c) => c.trim())) partes.push(celdas.join(" | "));
    });
  });
  return partes.join("\n").slice(0, 200_000);
}

export async function extraerPrecios(buf: Buffer, mime: string, nombre: string): Promise<FilaPrecio[]> {
  const key = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  if (!key) throw new Error("La extracción con IA no está configurada.");

  const esPlanilla = /\.(csv|xlsx)$/i.test(nombre);
  const partes: unknown[] = [{ text: PROMPT }];
  if (esPlanilla) partes.push({ text: await planillaATexto(buf, nombre) });
  else partes.push({ inlineData: { mimeType: mime, data: buf.toString("base64") } });

  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODELO}:generateContent`, {
    method: "POST",
    headers: { "x-goog-api-key": key, "content-type": "application/json" },
    body: JSON.stringify({ contents: [{ parts: partes }], generationConfig: { responseMimeType: "application/json", responseSchema: ESQUEMA, temperature: 0 } }),
    signal: AbortSignal.timeout(55_000),
  });
  if (!r.ok) throw new Error(`La IA no pudo procesar el archivo (${r.status}).`);
  const j = await r.json();
  const texto: string | undefined = j.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("");
  if (!texto) throw new Error("La IA no devolvió resultados.");
  const { productos } = JSON.parse(texto) as { productos: { producto: string; unidad?: string | null; precio: number }[] };
  return productos
    .filter((p) => p.producto?.trim() && Number.isFinite(p.precio) && p.precio >= 0)
    .slice(0, 1000)
    .map((p) => ({ producto: p.producto.trim().slice(0, 200), unidad: p.unidad?.trim() ? p.unidad.trim().slice(0, 60) : null, precio: Math.round(p.precio * 100) / 100 }));
}
