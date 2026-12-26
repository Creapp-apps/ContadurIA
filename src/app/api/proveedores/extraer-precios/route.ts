import { NextResponse } from "next/server";
import { getContext } from "@/lib/auth";
import { extraerPrecios, MAX_BYTES_IA, MAX_CHARS_TEXTO, MIMES_IA } from "@/lib/gemini-precios";

export const maxDuration = 60;

export async function POST(req: Request) {
  let ctx;
  try { ctx = await getContext(); } catch { return NextResponse.json({ message: "Tu sesión venció. Volvé a ingresar." }, { status: 401 }); }
  if (!ctx.puedeEscribir) return NextResponse.json({ message: "Tu rol solo permite ver los datos." }, { status: 403 });

  const fd = await req.formData().catch(() => null);
  const texto = fd?.get("texto");
  if (typeof texto === "string") {
    if (!texto.trim()) return NextResponse.json({ message: "Pegá primero el texto con los precios." }, { status: 400 });
    if (texto.length > MAX_CHARS_TEXTO) return NextResponse.json({ message: "El texto es demasiado largo (máximo 20.000 caracteres)." }, { status: 413 });
    try { return NextResponse.json({ items: await extraerPrecios({ texto }) }); }
    catch (e) { return NextResponse.json({ message: e instanceof Error ? e.message : "No pudimos leer el texto." }, { status: 502 }); }
  }
  const archivo = fd?.get("archivo");
  if (!(archivo instanceof File)) return NextResponse.json({ message: "Falta el archivo." }, { status: 400 });
  const esPlanilla = /\.(csv|xlsx)$/i.test(archivo.name);
  if (!esPlanilla && !MIMES_IA.includes(archivo.type)) return NextResponse.json({ message: "Formato no admitido. Subí un PDF, una imagen, un Excel (.xlsx) o un CSV." }, { status: 415 });
  if (archivo.size > MAX_BYTES_IA) return NextResponse.json({ message: "El archivo supera los 4 MB." }, { status: 413 });

  try {
    const items = await extraerPrecios({ buf: Buffer.from(await archivo.arrayBuffer()), mime: archivo.type, nombre: archivo.name });
    return NextResponse.json({ items });
  } catch (e) {
    return NextResponse.json({ message: e instanceof Error ? e.message : "No pudimos leer el archivo." }, { status: 502 });
  }
}
