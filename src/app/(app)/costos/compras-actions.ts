"use server";
import { getContext } from "@/lib/auth";

export type FilaCompra = {
  recepcion: string; orden: number; fecha: string; proveedor: string; cuit: string; codigo: string; producto: string; color: string;
  pedida: number; recibida: number; precio: number; iva: number; importe: number; costoUnitario: number;
};
export type OrdenCompra = {
  recepcion: string; orden: number; fecha: string; proveedor: string; cuit: string;
  mercaderia: number; envio: number; otros: number; impuestos: number; totalPedido: number; totalRecibido: number;
};
export type Detalle = { ok: true; filas: FilaCompra[]; ordenes: OrdenCompra[] } | { ok: false; error: string };

const esFecha = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
const fallo: Detalle = { ok: false, error: "No pudimos leer las compras." };

export async function comprasDetalle({ desde, hasta, proveedorId }: { desde: string; hasta: string; proveedorId: string }): Promise<Detalle> {
  const ctx = await getContext();
  const filas: FilaCompra[] = [], ordenes: OrdenCompra[] = [];
  // De a 100 órdenes: mantiene cada consulta de costos por debajo del corte de 1000 filas de Supabase en la práctica.
  for (let i = 0; ; i += 100) {
    let q = ctx.supabase.from("pedidos_compra").select("*, proveedores(nombre, cuit)").eq("estado", "recibido");
    if (esFecha(desde)) q = q.gte("fecha_recepcion", desde);
    if (esFecha(hasta)) q = q.lte("fecha_recepcion", hasta);
    if (proveedorId) q = q.eq("proveedor_id", proveedorId);
    const { data: pedidos, error } = await q.order("fecha_recepcion").order("numero").range(i, i + 99);
    if (error) return fallo;
    if (!pedidos.length) break;
    const ids = pedidos.map((p) => p.id);
    const items = [], costos = [];
    for (let d = 0; ; d += 1000) {
      const [a, b] = await Promise.all([
        ctx.supabase.from("pedido_items").select("*").in("pedido_id", ids).order("id").range(d, d + 999),
        ctx.supabase.from("v_pedido_items_costo_real").select("item_id, costo_unitario_real").in("pedido_id", ids).order("item_id").range(d, d + 999),
      ]);
      if (a.error || b.error) return fallo;
      items.push(...a.data); costos.push(...b.data);
      if (a.data.length < 1000) break;
    }
    const costo = new Map(costos.map((c) => [c.item_id, Number(c.costo_unitario_real)]));
    for (const p of pedidos) {
      const base = { recepcion: p.fecha_recepcion ?? p.fecha, orden: p.numero, fecha: p.fecha, proveedor: p.proveedor_nombre ?? p.proveedores?.nombre ?? "—", cuit: p.proveedor_cuit ?? p.proveedores?.cuit ?? "" };
      ordenes.push({ ...base, mercaderia: Number(p.subtotal_mercaderia), envio: Number(p.envio_proveedor), otros: Number(p.otros_cargos), impuestos: Number(p.impuestos_adicionales), totalPedido: Number(p.total_pedido ?? p.total), totalRecibido: Number(p.total) });
      for (const it of items.filter((x) => x.pedido_id === p.id)) {
        const recibida = Number(it.cantidad_recibida ?? it.cantidad), precio = Number(it.precio_unitario);
        filas.push({ ...base, codigo: it.codigo_proveedor ?? "", producto: it.descripcion, color: it.color ?? "", pedida: Number(it.cantidad), recibida, precio, iva: Number(it.iva_alicuota), importe: Math.round(precio * recibida * 100) / 100, costoUnitario: costo.get(it.id) ?? 0 });
      }
    }
    if (pedidos.length < 100) break;
  }
  return { ok: true, filas, ordenes };
}
