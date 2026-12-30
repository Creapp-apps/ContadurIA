"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Res } from "@/app/(app)/control/actions";
import { getContext } from "@/lib/auth";
import { nombreComprobante } from "@/lib/comprobantes";
import { controlar, paresExactos, type Hallazgo } from "@/lib/control-cruzado";
import { emparejar } from "@/lib/gemini-cruce";
import { formatPesos } from "@/lib/pesos";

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

export type Revision = { ok: true; hallazgos: Hallazgo[]; conIA: boolean; facturas: string; ordenes: string } | { ok: false; error: string };

/** Cruza la compra con su factura y sus pagos. No modifica nada. */
export async function revisarCompra(pedidoId: string): Promise<Revision> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return { ok: false, error: "Tu rol solo permite ver los datos." };
  if (!z.uuid().safeParse(pedidoId).success) return { ok: false, error: "Orden inválida." };
  const db = ctx.supabase;
  const { data: v } = await db.from("factura_pedido").select("comprobante_id").eq("pedido_id", pedidoId).maybeSingle();
  if (!v) return { ok: false, error: "Esta compra todavía no tiene factura." };
  // Una factura puede cubrir varias órdenes: se revisan juntas.
  const { data: vinculos } = await db.from("factura_pedido").select("pedido_id").eq("comprobante_id", v.comprobante_id);
  const ids = (vinculos ?? []).map((x) => x.pedido_id);
  const [{ data: pedidos }, { data: facturas }, { data: pagos }, { data: controles }] = await Promise.all([
    db.from("pedidos_compra").select("numero, fecha, total, envio_proveedor, condicion_iva, proveedores(emite), pedido_items(descripcion, color, cantidad, cantidad_recibida, precio_unitario)").in("id", ids).neq("estado", "anulado"),
    db.from("comprobantes").select("tipo, punto_venta, numero, fecha, total, neto, iva, percepciones, otros, comprobante_items(descripcion, cantidad, precio_unitario, alicuota_iva, importe, orden)").eq("id", v.comprobante_id),
    db.from("pagos").select("monto").in("pedido_id", ids).eq("estado", "pagado"),
    db.from("controles_calidad").select("rechazadas, repuestas").in("pedido_id", ids).eq("reclamo", "abierto"),
  ]);
  if (!pedidos?.length || !facturas?.length) return { ok: false, error: "No pudimos leer la compra o la factura." };

  const n = (x: number | string | null) => (x == null ? null : Number(x));
  const items = pedidos.flatMap((p) => p.pedido_items.map((i) => ({ descripcion: `${i.descripcion}${i.color ? ` ${i.color}` : ""}`, cantidad: Number(i.cantidad_recibida ?? i.cantidad), precio: Number(i.precio_unitario) }))).filter((i) => i.cantidad > 0);
  const cruce = facturas.map((f) => ({ nombre: nombreComprobante(f.tipo, f.punto_venta, f.numero), tipo: f.tipo, fecha: f.fecha, total: Number(f.total), neto: n(f.neto), iva: n(f.iva), percepciones: n(f.percepciones), otros: n(f.otros),
    items: [...f.comprobante_items].sort((a, b) => a.orden - b.orden).map((i) => ({ descripcion: i.descripcion, cantidad: n(i.cantidad), precio_unitario: n(i.precio_unitario), alicuota_iva: n(i.alicuota_iva), importe: n(i.importe) })) }));

  const pedidas = items.map((i) => i.descripcion), renglones = cruce.flatMap((f) => f.items.map((i) => i.descripcion));
  let pares = paresExactos(pedidas, renglones), conIA = false;
  if (pares.includes(null) && pedidas.length) {
    try {
      const ia = await emparejar(pedidas, renglones);
      pares = pares.map((p, k) => p ?? ia[k]);
      conIA = true;
    } catch (e) { return { ok: false, error: e instanceof Error && e.message.length < 100 ? e.message : "La IA no respondió. Probá de nuevo." }; }
  }
  const hallazgos = controlar({
    compras: pedidos.map((p) => ({ numero: p.numero, fecha: p.fecha, total: Number(p.total), envio: Number(p.envio_proveedor) })), items, facturas: cruce, pares,
    emite: pedidos[0].proveedores?.emite ?? null, condicionIva: pedidos[0].condicion_iva,
    pagado: (pagos ?? []).reduce((s, g) => s + Number(g.monto), 0),
    enReclamo: (controles ?? []).reduce((s, c) => s + Number(c.rechazadas) - Number(c.repuestas), 0),
  }, formatPesos);
  return { ok: true, hallazgos, conIA, facturas: cruce.map((f) => f.nombre).join(", "), ordenes: pedidos.map((p) => `#${String(p.numero).padStart(5, "0")}`).join(", ") };
}
