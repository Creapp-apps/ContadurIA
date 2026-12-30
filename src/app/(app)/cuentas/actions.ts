"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getContext } from "@/lib/auth";

type Resultado = { ok: true; aplicado: number } | { ok: false; error: string };
const uuid = z.uuid();
const refrescar = () => { revalidatePath("/cuentas"); revalidatePath("/pagos"); revalidatePath("/pipeline"); };

/** Descuenta el saldo a favor de la deuda del proveedor; con `pedidoId`, solo de ese pedido. */
export async function aplicarFavor(proveedorId: string, pedidoId?: string): Promise<Resultado> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return { ok: false, error: "Tu rol solo permite ver los datos." };
  if (!uuid.safeParse(proveedorId).success || (pedidoId && !uuid.safeParse(pedidoId).success)) return { ok: false, error: "Saldo inválido." };
  const { data, error } = await ctx.supabase.rpc("aplicar_favor", { p_proveedor: proveedorId, p_pedido: pedidoId });
  if (error) return { ok: false, error: error.message.length < 140 ? error.message : "No pudimos usar el saldo." };
  refrescar();
  return { ok: true, aplicado: Number(data) };
}

/** Marca que una nota de crédito documenta un reclamo o un faltante que ya estaba contado. */
export async function vincularNota(notaId: string, tipo: "reclamo" | "faltante", origenId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return { ok: false, error: "Tu rol solo permite ver los datos." };
  if (!uuid.safeParse(notaId).success || !uuid.safeParse(origenId).success) return { ok: false, error: "Datos inválidos." };
  const { error } = await ctx.supabase.rpc("vincular_nota", { p_nota: notaId, p_tipo: tipo, p_origen: origenId });
  if (error) return { ok: false, error: error.message.length < 140 ? error.message : "No pudimos vincular la nota." };
  refrescar();
  return { ok: true };
}

export type PorCubrir = { tipo: "reclamo" | "faltante"; origenId: string; etiqueta: string; monto: number };

/** Lo que una nota de crédito de este proveedor podría estar documentando: descuentos de reclamos y faltantes. */
export async function porCubrir(proveedorId: string): Promise<PorCubrir[]> {
  const ctx = await getContext();
  if (!uuid.safeParse(proveedorId).success) return [];
  const [{ data: reclamos }, { data: pedidos }, { data: faltantes }, { data: cubiertos }] = await Promise.all([
    ctx.supabase.from("v_saldos_a_favor").select("origen_id, numero, descripcion, total").eq("proveedor_id", proveedorId).eq("tipo", "reclamo"),
    ctx.supabase.from("pedidos_compra").select("id, numero").eq("proveedor_id", proveedorId).neq("estado", "anulado"),
    ctx.supabase.from("v_faltantes").select("pedido_id, monto"),
    ctx.supabase.from("nota_cubre").select("origen_id").eq("tipo", "faltante"),
  ]);
  const numero = new Map((pedidos ?? []).map((p) => [p.id, p.numero]));
  const ya = new Set((cubiertos ?? []).map((c) => c.origen_id));
  const orden = (n: number | null | undefined) => `#${String(n).padStart(5, "0")}`;
  return [
    ...(reclamos ?? []).map((r) => ({ tipo: "reclamo" as const, origenId: r.origen_id!, etiqueta: `el reclamo de ${r.descripcion} (orden ${orden(r.numero)})`, monto: Number(r.total) })),
    ...(faltantes ?? []).filter((f) => numero.has(f.pedido_id!) && !ya.has(f.pedido_id!)).map((f) => ({ tipo: "faltante" as const, origenId: f.pedido_id!, etiqueta: `lo que no llegó de la orden ${orden(numero.get(f.pedido_id!))}`, monto: Number(f.monto) })),
  ];
}
