import "server-only";
import { TIPOS_COMPROBANTE, type ComprobanteLeido } from "./comprobantes";

const MODELO = process.env.GEMINI_MODEL || "gemini-3.5-flash";

const PROMPT = `Sos un asistente contable argentino. La imagen o PDF adjunto es un comprobante de COMPRA (factura, factura X, presupuesto, remito, ticket, nota de crédito o débito). Transcribí sus datos.
Reglas:
- "emisor": el que VENDE y emite el comprobante, nunca el cliente o receptor.
- Datos de contacto del "emisor": "telefono", "email", "pagina_web", "ciudad", "provincia", "codigo_postal" y "condicion_venta" (Contado, Cuenta corriente, 30 días…) solo si figuran impresos. "direccion" es calle y número, sin ciudad ni provincia.
- "receptor": el cliente, A QUIEN se le emite el comprobante, con su CUIT o DNI. Nunca pongas ahí el CUIT del emisor. Si no figura, null.
- NUNCA inventes, calcules ni completes datos. Si algo no figura o no se lee con claridad, devolvé null.
- "tipo": según la letra o el título. "X" o "documento no válido como factura" es factura_x; un presupuesto o cotización es presupuesto.
- "punto_venta" y "numero": de "0003-00001234" son 3 y 1234.
- Fechas en formato AAAA-MM-DD. En Argentina se escriben día/mes/año. "fecha_vencimiento" es la del vencimiento del PAGO, no la del CAE.
- Importes en número con punto decimal, sin símbolo ni separador de miles. En el comprobante el punto suele ser separador de miles y la coma, decimal.
- "iva": suma de todo el IVA discriminado. "percepciones": suma de percepciones de IVA, Ingresos Brutos u otras. "otros": impuestos internos, envío o recargos que sumen al total y no sean renglones.
- "items": TODOS los renglones del detalle, en orden, sin omitir ni agrupar ninguno. "importe" es el subtotal del renglón tal como figura. Las bonificaciones van como renglón con importe negativo. No incluyas filas de subtotal, IVA ni total.`;

const txt = { type: "STRING", nullable: true } as const, num = { type: "NUMBER", nullable: true } as const;
const obj = (properties: Record<string, unknown>, required = Object.keys(properties)) => ({ type: "OBJECT", properties, required });
const ESQUEMA = obj({
  emisor: obj({ nombre: txt, cuit: txt, condicion_iva: { type: "STRING", nullable: true, enum: ["responsable_inscripto", "monotributo", "exento", "consumidor_final"] }, direccion: txt, telefono: txt, email: txt, pagina_web: txt, ciudad: txt, provincia: txt, codigo_postal: txt, condicion_venta: txt }),
  receptor: obj({ nombre: txt, cuit: txt }),
  tipo: { type: "STRING", enum: TIPOS_COMPROBANTE.map(([k]) => k) },
  punto_venta: num, numero: num, fecha: txt, fecha_vencimiento: txt, cae: txt,
  neto: num, iva: num, percepciones: num, otros: num, total: num,
  items: { type: "ARRAY", items: obj({ codigo: txt, descripcion: { type: "STRING" }, cantidad: num, unidad: txt, precio_unitario: num, alicuota_iva: num, importe: num }, ["descripcion"]) },
});

export async function leerComprobante(buf: Buffer, mime: string): Promise<ComprobanteLeido> {
  const key = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  if (!key) throw new Error("La lectura con IA no está configurada.");
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODELO}:generateContent`, {
    method: "POST",
    headers: { "x-goog-api-key": key, "content-type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: PROMPT }, { inlineData: { mimeType: mime, data: buf.toString("base64") } }] }],
      generationConfig: { responseMimeType: "application/json", responseSchema: ESQUEMA, temperature: 0 },
    }),
    signal: AbortSignal.timeout(55_000),
  });
  if (!r.ok) throw new Error(`La IA no pudo procesar el archivo (${r.status}).`);
  const j = await r.json();
  const texto: string = j.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";
  if (j.candidates?.[0]?.finishReason === "MAX_TOKENS") throw new Error("El comprobante es demasiado largo y la lectura quedó incompleta. Subilo por partes.");
  if (!texto) throw new Error("La IA no devolvió resultados.");
  const d = JSON.parse(texto) as ComprobanteLeido;
  return { ...d, emisor: d.emisor ?? { nombre: null, cuit: null, condicion_iva: null, direccion: null }, receptor: d.receptor ?? { nombre: null, cuit: null }, items: (d.items ?? []).filter((i) => i.descripcion?.trim()) };
}
