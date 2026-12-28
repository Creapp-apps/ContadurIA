import { NextResponse } from "next/server";
import { getContext } from "@/lib/auth";
import { controlReceptor } from "@/lib/comprobantes";
import { leerComprobante } from "@/lib/gemini-comprobante";
import { MAX_BYTES_IA, MIMES_IA } from "@/lib/gemini-precios";

export const maxDuration = 60;

const clave = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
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
    const datos = await leerComprobante(Buffer.from(await archivo.arrayBuffer()), archivo.type);
    // ¿Proveedor ya cargado? Primero por CUIT; si no, por nombre exacto.
    const { data } = await ctx.supabase.from("proveedores").select("id, nombre, cuit").limit(5000);
    const cuit = datos.emisor.cuit?.replace(/\D/g, "") ?? "";
    const p = (cuit.length === 11 ? data?.find((x) => x.cuit?.replace(/\D/g, "") === cuit) : undefined)
      ?? (datos.emisor.nombre ? data?.find((x) => clave(x.nombre) === clave(datos.emisor.nombre!)) : undefined);
    const { data: org } = await ctx.supabase.from("organizations").select("cuit").eq("id", ctx.orgId).single();
    return NextResponse.json({ datos, proveedorId: p?.id ?? null, control: controlReceptor(datos.receptor.cuit, org?.cuit ?? null), empresaCuit: org?.cuit ?? null });
  } catch (e) {
    return fallo(e instanceof Error ? e.message : "No pudimos leer el comprobante.", 502);
  }
}
