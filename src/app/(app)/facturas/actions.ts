"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Res } from "@/app/(app)/control/actions";
import { getContext } from "@/lib/auth";
import { nombreComprobante } from "@/lib/comprobantes";
import { controlar, paresExactos, type Hallazgo } from "@/lib/control-cruzado";
import { FACTURAS_LEGALES } from "@/lib/facturas";
import { estadoFactura, grupos } from "@/lib/facturacion";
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

export async function desvincularFactura(pedidoId: string, comprobanteId: string): Promise<Res> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return { ok: false, error: "Tu rol solo permite ver los datos." };
  if (!z.tuple([z.uuid(), z.uuid()]).safeParse([pedidoId, comprobanteId]).success) return { ok: false, error: "Orden inválida." };
  const { error } = await ctx.supabase.from("factura_pedido").delete().eq("pedido_id", pedidoId).eq("comprobante_id", comprobanteId);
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
  const compra = await grupoDe(db, pedidoId);
  if (!compra?.facturas.length) return { ok: false, error: "Esta compra todavía no tiene factura." };
  const ids = compra.ordenes;
  const [{ data: pedidos }, { data: facturas }, { data: pagos }, { data: controles }] = await Promise.all([
    db.from("pedidos_compra").select("numero, fecha, total, envio_proveedor, condicion_iva, proveedores(emite), pedido_items(descripcion, color, cantidad, cantidad_recibida, precio_unitario)").in("id", ids),
    db.from("comprobantes").select("tipo, punto_venta, numero, fecha, total, neto, iva, percepciones, otros, comprobante_items(descripcion, cantidad, precio_unitario, alicuota_iva, importe, orden)").in("id", compra.facturas),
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

/** La compra con todas las que comparten factura, y sus importes. */
async function grupoDe(db: Awaited<ReturnType<typeof getContext>>["supabase"], pedidoId: string) {
  const { data: pedido } = await db.from("pedidos_compra").select("proveedor_id").eq("id", pedidoId).maybeSingle();
  if (!pedido) return null;
  const [{ data: pedidos }, { data: facturas }] = await Promise.all([
    db.from("pedidos_compra").select("id, total").eq("proveedor_id", pedido.proveedor_id).eq("estado", "recibido"),
    db.from("comprobantes").select("id, total").eq("proveedor_id", pedido.proveedor_id).in("tipo", FACTURAS_LEGALES),
  ]);
  const { data: vinculos } = await db.from("factura_pedido").select("pedido_id, comprobante_id").in("comprobante_id", (facturas ?? []).map((f) => f.id));
  return grupos((pedidos ?? []).map((p) => ({ id: p.id, total: Number(p.total) })), (facturas ?? []).map((f) => ({ id: f.id, total: Number(f.total) })), vinculos ?? []).get(pedidoId) ?? null;
}

/** «Está bien así»: la alerta se apaga y queda el porqué en el historial de cada orden. */
export async function darPorBuena(pedidoId: string, nota: string): Promise<Res> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return { ok: false, error: "Tu rol solo permite ver los datos." };
  if (!z.tuple([z.uuid(), z.string().trim().min(5).max(400)]).safeParse([pedidoId, nota]).success) return { ok: false, error: "Escribí la justificación." };
  const g = await grupoDe(ctx.supabase, pedidoId);
  if (!g?.facturas.length) return { ok: false, error: "Primero cargá la factura." };
  await ctx.supabase.from("factura_cierres").delete().in("pedido_id", g.ordenes);
  const { error } = await ctx.supabase.from("factura_cierres").insert(g.ordenes.map((id) => ({ pedido_id: id, org_id: ctx.orgId, nota: nota.trim(), facturado: g.facturado, comprado: g.comprado })));
  if (error) return { ok: false, error: "No pudimos guardar la justificación." };
  revalidatePath("/facturas"); revalidatePath("/cuentas");
  return { ok: true };
}

export async function reabrirFactura(pedidoId: string): Promise<Res> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir || !z.uuid().safeParse(pedidoId).success) return { ok: false, error: "No tenés permiso." };
  const { error } = await ctx.supabase.from("factura_cierres").delete().eq("pedido_id", pedidoId);
  if (error) return { ok: false, error: "No pudimos reabrirla." };
  revalidatePath("/facturas"); revalidatePath("/cuentas");
  return { ok: true };
}

/** Las compras de un proveedor que todavía esperan factura, para elegir a cuál corresponde la que se está cargando. */
export async function comprasSinFactura(proveedorId: string): Promise<{ id: string; numero: number; falta: number }[]> {
  const { supabase: db } = await getContext();
  const { data: pedidos } = await db.from("pedidos_compra").select("id, numero, total").eq("proveedor_id", proveedorId).in("estado", ["confirmado", "en_camino", "recibido"]).order("numero").limit(500);
  if (!pedidos?.length) return [];
  const { data: vinculos } = await db.from("factura_pedido").select("pedido_id, comprobante_id").in("pedido_id", pedidos.map((p) => p.id));
  const ids = (vinculos ?? []).map((v) => v.comprobante_id);
  const { data: facturas } = ids.length ? await db.from("comprobantes").select("id, total").in("id", ids).in("tipo", FACTURAS_LEGALES) : { data: [] };
  const mapa = grupos(pedidos.map((p) => ({ id: p.id, total: Number(p.total) })), (facturas ?? []).map((f) => ({ id: f.id, total: Number(f.total) })), vinculos ?? []);
  return pedidos.flatMap((p) => {
    const g = mapa.get(p.id)!, estado = estadoFactura(g, undefined);
    return estado === "sin" || estado === "falta" ? [{ id: p.id, numero: p.numero, falta: g.facturas.length ? g.falta : Number(p.total) }] : [];
  });
}
