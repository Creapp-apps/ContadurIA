"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getContext } from "@/lib/auth";

type Res = { ok: true; numero?: number } | { ok: false; error: string };
const Venta = z.object({
  fecha: z.iso.date(),
  cliente: z.string().max(120),
  items: z.array(z.object({ producto_id: z.uuid(), cantidad: z.number().positive(), precio: z.number().min(0) })).min(1).max(100),
});
// Solo se muestran los mensajes que escribimos en la base; el resto puede filtrar detalles internos.
const mensaje = (m: string, generico: string) => (/^(La |No |Ya |Esa |Revisá|Producto)/.test(m) ? m : generico);
const refrescar = () => ["/ventas", "/stock", "/informes", "/costos", "/"].forEach((r) => revalidatePath(r));

export async function registrarVenta(venta: z.input<typeof Venta>): Promise<Res> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return { ok: false, error: "Tu rol solo permite ver los datos." };
  const v = Venta.safeParse(venta);
  if (!v.success) return { ok: false, error: "Revisá los datos de la venta." };
  const { data, error } = await ctx.supabase.rpc("registrar_venta", { p_fecha: v.data.fecha, p_cliente: v.data.cliente, p_items: v.data.items });
  if (error) return { ok: false, error: mensaje(error.message, "No pudimos registrar la venta.") };
  refrescar();
  return { ok: true, numero: data };
}

export async function anularVenta(id: string): Promise<Res> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return { ok: false, error: "Tu rol solo permite ver los datos." };
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Venta inválida." };
  const { error } = await ctx.supabase.rpc("anular_venta", { p_venta: id });
  if (error) return { ok: false, error: mensaje(error.message, "No pudimos anular la venta.") };
  refrescar();
  return { ok: true };
}
