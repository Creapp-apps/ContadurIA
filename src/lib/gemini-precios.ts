import "server-only";

export type FilaPrecio = { codigo: string | null; colores: string[]; producto: string; unidad: string | null; precio: number | null; precio_venta: number | null; precios_rotulados: boolean; incluye_iva: boolean | null; iva_alicuota: number | null };

const MODELO = process.env.GEMINI_MODEL || "gemini-3.5-flash";
export const MIMES_IA = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
export const MAX_BYTES_IA = 4 * 1024 * 1024; // límite del cuerpo de una función en Vercel (4,5 MB)

const PROMPT = `Sos un asistente contable argentino. Del contenido adjunto (una lista de precios de un proveedor: archivo o texto) extraé TODOS los productos que ofrece, tengan o no precio.
Reglas:
- Un producto o variante ofrecido SIN un precio propio escrito junto a él va igual en la lista, con "precio": null. NUNCA le copies ni le deduzcas el precio de otro producto, de otra variante, de otra página o de un título, aunque parezca evidente que cuesta lo mismo.
- Si el nombre de una variante no se entiende solo (por ejemplo "CON GUARDA PAMPA"), anteponé el nombre del producto del que es variante.
- "codigo": código, SKU o referencia del producto SOLO si el proveedor lo informa de forma explícita (por ejemplo en una columna "Código", "Cód.", "Art." o "SKU", o delante del nombre). Si la lista no tiene códigos, devolvé null en todos. NUNCA inventes, deduzcas ni generes un código; no uses el número de renglón, ni el precio, ni partes del nombre como código.
- "colores": lista de colores disponibles de ese producto SOLO si el documento los informa de forma explícita para ese producto (por ejemplo "Colores: rojo, azul, negro" o una columna "Color"). Si el producto no tiene colores informados, devolvé una lista vacía []. NUNCA inventes colores ni los deduzcas de fotos, de la marca o del nombre del producto.
- "producto": nombre completo tal como figura (incluí marca, medida o presentación si es parte del nombre).
- "unidad": unidad o presentación si aparece (ej: "caja x12", "kg", "unidad"); si no aparece, null.
- "precio": el precio de COMPRA (costo para quien recibe la lista), en pesos, sin símbolo ni separadores de miles, con punto decimal. Si hay variantes del costo (sin IVA / con IVA), usá la que es sin IVA; si no se distingue, la primera.
- "precio_venta": precio de venta al público o sugerido de reventa, si la lista lo informa además del costo; si no, null. No pongas acá una variante con IVA del mismo costo ni un precio por cantidad.
- Muchas listas muestran dos precios por producto sin decir cuál es cuál (por ejemplo uno en un círculo o etiqueta chica y otro grande junto al nombre). En ese caso el MENOR es el costo ("precio") y el MAYOR la venta sugerida ("precio_venta"), sin importar el tamaño de la letra ni cuál aparece primero.
- "precios_rotulados": true SOLO si el documento dice con palabras cuál es el costo y cuál la venta ("costo", "precio gremio", "PVP", "venta sugerida", "público"). Un título general del proveedor como "Mayorista" o "Distribuidor" no cuenta. Si no, false.
- "incluye_iva": true si el documento dice que ese precio incluye IVA ("IVA incluido", "precio final", columna "con IVA"); false si dice que no lo incluye ("+ IVA", "más IVA", "sin IVA", "neto"). Si no lo aclara, null. No lo deduzcas.
- "iva_alicuota": porcentaje de IVA (21, 10.5, 27) solo si el documento lo informa; si no, null.
- Ignorá encabezados, títulos, teléfonos, condiciones comerciales y totales.
- "descuentos": si el documento o mensaje ofrece descuentos o precios escalonados según el monto o la cantidad comprada (por ejemplo "desde $500.000, 20% off", "llevando 200 unidades, 10% menos"), copiá esas condiciones tal como figuran, una por renglón. Si no hay ninguna, null. No las inventes, no las calcules y no las apliques a los precios: "precio" es siempre el precio de lista sin descuento.
- Si el contenido es un mensaje de chat (por ejemplo WhatsApp), ignorá fechas, horas, nombres de quien escribe, saludos y comentarios; tomá solo las líneas con productos y precios. Entendé formatos informales como "yerba 1kg x 4500", "$1.500", "1500 la caja", "x kg".
- No inventes productos ni precios. Si no hay una lista de precios, devolvé una lista vacía.`;

const ESQUEMA = {
  type: "OBJECT",
  properties: {
    productos: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: { codigo: { type: "STRING", nullable: true }, colores: { type: "ARRAY", items: { type: "STRING" } }, producto: { type: "STRING" }, unidad: { type: "STRING", nullable: true }, precio: { type: "NUMBER", nullable: true }, precio_venta: { type: "NUMBER", nullable: true }, precios_rotulados: { type: "BOOLEAN" }, incluye_iva: { type: "BOOLEAN", nullable: true }, iva_alicuota: { type: "NUMBER", nullable: true } },
        required: ["producto", "precio"],
      },
    },
    descuentos: { type: "STRING", nullable: true },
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

export const MAX_CHARS_TEXTO = 20_000;

export type EntradaPrecios = { buf: Buffer; mime: string; nombre: string } | { texto: string };

/** Sin rótulos en el documento, el costo es siempre el menor: no dependemos de que la IA haya cumplido la regla. */
function separarPrecios(precio: number, venta: number | null | undefined, rotulados: boolean | null | undefined) {
  const r = (n: number) => Math.round(n * 100) / 100;
  if (venta == null || !Number.isFinite(venta) || venta <= 0 || r(venta) === r(precio)) return { precio: r(precio), precio_venta: null, precios_rotulados: false };
  const invertir = !rotulados && venta < precio;
  return { precio: r(invertir ? venta : precio), precio_venta: r(invertir ? precio : venta), precios_rotulados: !!rotulados };
}

export async function extraerPrecios(entrada: EntradaPrecios): Promise<{ items: FilaPrecio[]; descuentos: string | null }> {
  const key = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  if (!key) throw new Error("La extracción con IA no está configurada.");

  const partes: unknown[] = [{ text: PROMPT }];
  // Texto de origen cuando lo tenemos (chat/planilla): sirve para descartar códigos que la IA no pudo haber leído.
  let fuente: string | null = null;
  if ("texto" in entrada) { fuente = entrada.texto.slice(0, MAX_CHARS_TEXTO); partes.push({ text: fuente }); }
  else if (/\.(csv|xlsx)$/i.test(entrada.nombre)) { fuente = await planillaATexto(entrada.buf, entrada.nombre); partes.push({ text: fuente }); }
  else partes.push({ inlineData: { mimeType: entrada.mime, data: entrada.buf.toString("base64") } });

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
  const { productos, descuentos } = JSON.parse(texto) as { descuentos?: string | null; productos: { codigo?: string | null; colores?: string[] | null; producto: string; unidad?: string | null; precio?: number | null; precio_venta?: number | null; precios_rotulados?: boolean | null; incluye_iva?: boolean | null; iva_alicuota?: number | null }[] };
  const items = productos
    .filter((p) => p.producto?.trim())
    .slice(0, 1000)
    .map((p) => ({
      // Sin código en el documento → null. Si podemos comparar con el texto original y el código no aparece, se descarta.
      codigo: (() => { const c = p.codigo?.trim().slice(0, 40); if (!c || (fuente && !fuente.toLowerCase().includes(c.toLowerCase()))) return null; return c; })(),
      colores: [...new Set((p.colores ?? []).map((c) => c.trim().slice(0, 30)).filter((c) => c && (!fuente || fuente.toLowerCase().includes(c.toLowerCase()))))].slice(0, 20),
      producto: p.producto.trim().slice(0, 200), unidad: p.unidad?.trim() ? p.unidad.trim().slice(0, 60) : null, // Sin precio propio queda vacío para completar a mano; nunca se rellena solo.
      ...(typeof p.precio === "number" && p.precio > 0 ? separarPrecios(p.precio, p.precio_venta, p.precios_rotulados) : { precio: null, precio_venta: null, precios_rotulados: false }),
      incluye_iva: p.incluye_iva ?? null, iva_alicuota: p.iva_alicuota === 21 || p.iva_alicuota === 10.5 || p.iva_alicuota === 27 ? p.iva_alicuota : null }));
  return { items, descuentos: descuentos?.trim() ? descuentos.trim().slice(0, 1000) : null };
}
