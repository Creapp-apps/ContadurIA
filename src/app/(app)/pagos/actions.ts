"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getContext } from "@/lib/auth";

export type Res = { ok: true } | { ok: false; error: string };
const MEDIOS = ["transferencia", "cheque", "echeq", "efectivo", "tarjeta", "otro"] as const;

export async function registrarPago(id: string, fecha: string, medio: string, cotizacion?: number): Promise<Res> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return { ok: false, error: "Tu rol solo permite ver los datos." };
  if (medio && !MEDIOS.includes(medio as (typeof MEDIOS)[number])) return { ok: false, error: "Medio de pago inválido." };
  const { error } = await ctx.supabase.rpc("marcar_pago", { p_id: id, p_fecha: (fecha || null) as unknown as string, p_medio: medio, ...(cotizacion ? { p_cotizacion: cotizacion } : {}) });
  if (error) return { ok: false, error: error.message.length < 140 ? error.message : "No pudimos registrar el pago." };
  revalidatePath("/pagos"); revalidatePath("/pedidos"); revalidatePath("/pipeline"); revalidatePath("/costos"); revalidatePath("/stock"); revalidatePath("/");
  return { ok: true };
}

const nuevo = z.object({
  proveedor_id: z.uuid("Elegí un proveedor."),
  comprobante: z.string().trim(),
  monto: z.number({ error: "El monto debe ser un número." }).positive("El monto debe ser mayor a cero."),
  fecha_vencimiento: z.string().min(10, "Indicá la fecha de vencimiento."),
  medio: z.string(),
  observaciones: z.string().trim(),
});

export async function crearPago(payload: unknown): Promise<Res> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return { ok: false, error: "Tu rol solo permite ver los datos." };
  const p = nuevo.safeParse(payload);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const d = p.data;
  const { error } = await ctx.supabase.from("pagos").insert({
    org_id: ctx.orgId, proveedor_id: d.proveedor_id, comprobante: d.comprobante || null, monto: d.monto,
    fecha_vencimiento: d.fecha_vencimiento, medio: (d.medio || null) as "otro" | null, observaciones: d.observaciones || null,
  });
  if (error) return { ok: false, error: "No pudimos crear el pago." };
  revalidatePath("/pagos");
  return { ok: true };
}

export async function anularPago(id: string): Promise<Res> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return { ok: false, error: "Tu rol solo permite ver los datos." };
  const { data: g } = await ctx.supabase.from("pagos").select("pedido_id").eq("id", id).maybeSingle();
  if (g?.pedido_id) return { ok: false, error: "Es el saldo de un pedido: la deuda sale de la compra. Para sacarla, anulá o corregí el pedido." };
  const { error } = await ctx.supabase.from("pagos").update({ estado: "anulado" }).eq("id", id).eq("estado", "pendiente");
  if (error) return { ok: false, error: "No pudimos anular el pago." };
  revalidatePath("/pagos");
  return { ok: true };
}
