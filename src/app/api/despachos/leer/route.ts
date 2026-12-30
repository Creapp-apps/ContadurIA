import { NextResponse } from "next/server";
import { getContext } from "@/lib/auth";
import { leerDespacho } from "@/lib/gemini-despacho";
import { MAX_BYTES_IA, MIMES_IA } from "@/lib/gemini-precios";

export const maxDuration = 60;

const fallo = (message: string, status: number) => NextResponse.json({ message }, { status });

export async function POST(req: Request) {
  let ctx;
  try { ctx = await getContext(); } catch { return fallo("Tu sesión venció. Volvé a ingresar.", 401); }
  if (!ctx.puedeEscribir) return fallo("Tu rol solo permite ver los datos.", 403);

  const archivo = (await req.formData().catch(() => null))?.get("archivo");
  if (!(archivo instanceof File) || !archivo.size) return fallo("Falta el archivo.", 400);
  if (!MIMES_IA.includes(archivo.type)) return fallo("Formato no admitido. Subí una foto (JPG, PNG, WEBP) o un PDF.", 415);
  if (archivo.size > MAX_BYTES_IA) return fallo("El archivo supera los 4 MB.", 413);

  try {
    return NextResponse.json({ datos: await leerDespacho(Buffer.from(await archivo.arrayBuffer()), archivo.type) });
  } catch (e) {
    return fallo(e instanceof Error ? e.message : "No pudimos leer el comprobante.", 502);
  }
}
