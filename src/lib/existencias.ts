import { todo } from "@/lib/capas";
import type { getContext } from "@/lib/auth";
import { porLlegar } from "@/lib/reposicion-minimos";

/** Productos con sus unidades en depósito y lo que viene en camino. */
export async function cargarExistencias(supabase: Awaited<ReturnType<typeof getContext>>["supabase"]) {
  const [{ data: prods }, { data: stock }, pedidos, revisiones] = await Promise.all([
    supabase.from("productos").select("*").order("nombre"),
    supabase.from("v_stock_actual").select("producto_id, stock"),
    todo((d) => supabase.from("pedidos_compra").select("estado, pedido_items(id, producto_id, descripcion, color, cantidad, cantidad_recibida, movimientos_stock(id))").neq("estado", "anulado").order("id").range(d, d + 999)),
    todo((d) => supabase.from("controles_calidad").select("pedido_item_id, aprobadas, reposicion_por_revisar").order("id").range(d, d + 999)),
  ]);
  const control = new Map(revisiones.map((c) => [c.pedido_item_id, c]));
  const viene = porLlegar((prods ?? []).filter((p) => p.activo), pedidos.map((p) => ({
    estado: p.estado,
    items: p.pedido_items.map((i) => ({
      producto_id: i.producto_id, descripcion: i.descripcion, color: i.color, cantidad: Number(i.cantidad), cantidad_recibida: i.cantidad_recibida == null ? null : Number(i.cantidad_recibida),
      conStock: i.movimientos_stock.length > 0, controlado: control.get(i.id)?.aprobadas != null, repuestasPorControlar: Number(control.get(i.id)?.reposicion_por_revisar ?? 0),
    })),
  })));
  const unidades = new Map((stock ?? []).map((s) => [s.producto_id, Number(s.stock)]));
  const productos = (prods ?? []).map((p) => ({ ...p, costo_actual: Number(p.costo_actual), precio_venta: p.precio_venta == null ? null : Number(p.precio_venta), stock_minimo: Number(p.stock_minimo), stock: unidades.get(p.id) ?? 0, viene: viene.porProducto.get(p.id) ?? null }));
  return { productos, nuevos: viene.nuevos };
}
