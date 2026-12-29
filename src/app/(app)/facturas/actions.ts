"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Res } from "@/app/(app)/control/actions";
import { getContext } from "@/lib/auth";

export async function vincularFactura(pedidoId: string, comprobanteId: string): Promise<Res> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return { ok: false, error: "Tu rol solo permite ver los datos." };
  if (!z.tuple([z.uuid(), z.uuid()]).safeParse([pedidoId, comprobanteId]).success) return { ok: false, error: "Factura inválida." };
  const { error } = await ctx.supabase.from("factura_pedido").insert({ org_id: ctx.orgId, pedido_id: pedidoId, comprobante_id: comprobanteId });
  if (error) return { ok: false, error: "No pudimos vincular la factura. Tiene que ser una factura A, B, C o M de ese proveedor." };
  revalidatePath("/facturas");
  return { ok: true };
}

export async function desvincularFactura(pedidoId: string): Promise<Res> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return { ok: false, error: "Tu rol solo permite ver los datos." };
  if (!z.uuid().safeParse(pedidoId).success) return { ok: false, error: "Orden inválida." };
  const { error } = await ctx.supabase.from("factura_pedido").delete().eq("pedido_id", pedidoId);
  if (error) return { ok: false, error: "No pudimos quitar la factura." };
  revalidatePath("/facturas");
  return { ok: true };
}
