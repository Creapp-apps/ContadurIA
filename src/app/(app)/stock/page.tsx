import { Suspense } from "react";
import { Cargando } from "@/components/shell/cargando";
import { getContext } from "@/lib/auth";
import { cargarCapas, todo } from "@/lib/capas";
import { fletePorUnidad, perdidaDe } from "@/lib/reclamos";
import { valuar } from "@/lib/valuacion";
import { porLlegar } from "@/lib/reposicion-minimos";
import type { Fallado } from "@/components/stock/no-vendible";
import { StockView, type Compra, type FilaStock } from "@/components/stock/stock-view";

async function Datos() {
  const { supabase, puedeEscribir } = await getContext();
  const [{ data: prods }, { data: stock }, { data: ingresos }, capas, pedidos, ventas, controles, liquidadas, abiertos, revisiones] = await Promise.all([
    supabase.from("productos").select("*").order("nombre"),
    supabase.from("v_stock_actual").select("producto_id, stock"),
    supabase.from("movimientos_stock").select("producto_id, costo_unitario, pedido_items(precio_unitario, costo_neto_unitario, pedidos_compra(numero, estado, envio_proveedor, otros_cargos, subtotal_mercaderia, pedido_items(cantidad, cantidad_recibida)))")
      .eq("tipo", "ingreso_compra").not("pedido_item_id", "is", null).order("fecha", { ascending: false }),
    cargarCapas(supabase),
    todo((d) => supabase.from("pedidos_compra").select("numero, total, pagos(monto, estado)").neq("estado", "anulado").order("id").range(d, d + 999)),
    todo((d) => supabase.from("movimientos_stock").select("producto_id, cantidad").eq("tipo", "venta").order("id").range(d, d + 999)),
    todo((d) => supabase.from("controles_calidad")
      .select("id, descripcion, rechazadas, repuestas, en_fallado, motivo, reclamo, reintegro_monto, envio_devolucion, pedido_id, pedidos_compra(numero, estado, envio_proveedor, proveedores(nombre), pedido_items(cantidad, cantidad_recibida)), pedido_items(precio_unitario, color), reclamo_salidas(id, tipo, cantidad, monto, fecha, nota)")
      .not("reclamo", "is", null).order("id").range(d, d + 999)),
    todo((d) => supabase.from("venta_items").select("cantidad, precio_unitario, ventas!inner(anulada_at), productos!inner(liquidacion)")
      .eq("productos.liquidacion", true).is("ventas.anulada_at", null).order("id").range(d, d + 999)),
    todo((d) => supabase.from("pedidos_compra").select("estado, pedido_items(id, producto_id, descripcion, color, cantidad, cantidad_recibida, movimientos_stock(id))").neq("estado", "anulado").order("id").range(d, d + 999)),
    todo((d) => supabase.from("controles_calidad").select("pedido_item_id, aprobadas, reposicion_por_revisar").order("id").range(d, d + 999)),
  ]);
  const ventasLiquidacion = liquidadas.reduce((t, v) => t + Number(v.cantidad) * Number(v.precio_unitario), 0);
  // Fallado: lo que está en reclamo y lo que quedó en casa. Un reclamo con reposición parcial puede estar en los dos.
  const fallados: Fallado[] = controles.filter((c) => c.pedidos_compra && c.pedidos_compra.estado !== "anulado").flatMap((c) => {
    const salidas = c.reclamo_salidas.map((s) => ({ id: s.id, tipo: s.tipo, cantidad: Number(s.cantidad), monto: Number(s.monto), fecha: s.fecha, nota: s.nota })).sort((a, b) => b.fecha.localeCompare(a.fecha));
    const pendientes = Number(c.rechazadas) - Number(c.repuestas), enCasa = Number(c.en_fallado);
    const perdido = perdidaDe({ estado: c.reclamo, importe: pendientes * Number(c.pedido_items?.precio_unitario ?? 0), devuelto: c.reintegro_monto == null ? null : Number(c.reintegro_monto), envio: Number(c.envio_devolucion), flete: pendientes * fletePorUnidad(Number(c.pedidos_compra!.envio_proveedor), c.pedidos_compra!.pedido_items) });
    const base = { id: c.id, producto: c.descripcion, color: c.pedido_items?.color ?? null, numero: c.pedidos_compra!.numero, pedidoId: c.pedido_id, proveedor: c.pedidos_compra!.proveedores?.nombre ?? "Proveedor", motivo: c.motivo };
    return [
      ...(c.reclamo === "abierto" ? [{ ...base, clave: `${c.id}-r`, unidades: pendientes, quedan: 0, enReclamo: true, salidas: [], perdido }] : []),
      ...(enCasa > 0 || c.reclamo !== "abierto" ? [{ ...base, clave: `${c.id}-f`, unidades: enCasa, quedan: Math.round((enCasa - salidas.reduce((t, s) => t + s.cantidad, 0)) * 1000) / 1000, enReclamo: false, salidas, perdido: c.reclamo === "abierto" ? 0 : perdido }] : []),
    ];
  });
  // Las ventas restan; una anulada devuelve lo que había restado, así que la suma ya queda neta.
  const vendidas = new Map<string, number>();
  for (const v of ventas) vendidas.set(v.producto_id, Math.round(((vendidas.get(v.producto_id) ?? 0) - Number(v.cantidad)) * 1000) / 1000);
  // Qué parte de cada compra falta pagar (0 a 1).
  const debe = new Map<number, number>();
  for (const p of pedidos) {
    const saldo = Number(p.total) - p.pagos.filter((g) => g.estado === "pagado").reduce((s, g) => s + Number(g.monto), 0);
    if (saldo > 0.01) debe.set(p.numero, Math.min(1, saldo / Number(p.total)));
  }
  // De lo que sigue en stock (valuado al último precio de compra), cuánto viene de compras sin terminar de pagar.
  const sinPagar = new Map<string, { unidades: number; valor: number }>();
  for (const p of capas) {
    for (const c of valuar(p.movimientos, "ultimo").capas) {
      const parte = c.orden == null ? 0 : debe.get(c.orden) ?? 0;
      if (!parte) continue;
      const previo = sinPagar.get(p.id) ?? { unidades: 0, valor: 0 };
      sinPagar.set(p.id, { unidades: previo.unidades + c.cantidad, valor: previo.valor + c.cantidad * c.costo * parte });
    }
  }
  const mapa = new Map((stock ?? []).map((s) => [s.producto_id, Number(s.stock)]));
  // Desglose de la última compra: el envío se divide en partes iguales por unidad; otros cargos, según el precio.
  const compras = new Map<string, Compra>();
  for (const m of ingresos ?? []) {
    const it = m.pedido_items, p = it?.pedidos_compra;
    if (!it || !p || p.estado === "anulado" || m.costo_unitario == null || compras.has(m.producto_id)) continue;
    const peso = Number(p.subtotal_mercaderia) > 0 ? Number(it.precio_unitario) / Number(p.subtotal_mercaderia) : 0;
    const unidades = p.pedido_items.reduce((s, i) => s + Number(i.cantidad_recibida ?? i.cantidad), 0);
    const base = Number(it.costo_neto_unitario), envio = unidades > 0 ? Number(p.envio_proveedor) / unidades : 0, otros = Number(p.otros_cargos) * peso, real = Number(m.costo_unitario);
    compras.set(m.producto_id, { numero: p.numero, base, envio, otros, impuestos: Math.max(0, Math.round((real - base - envio - otros) * 100) / 100), real });
  }
  const control = new Map(revisiones.map((c) => [c.pedido_item_id, c]));
  const viene = porLlegar((prods ?? []).filter((p) => p.activo), abiertos.map((p) => ({
    estado: p.estado,
    items: p.pedido_items.map((i) => ({
      producto_id: i.producto_id, descripcion: i.descripcion, color: i.color, cantidad: Number(i.cantidad), cantidad_recibida: i.cantidad_recibida == null ? null : Number(i.cantidad_recibida),
      conStock: i.movimientos_stock.length > 0, controlado: control.get(i.id)?.aprobadas != null, repuestasPorControlar: Number(control.get(i.id)?.reposicion_por_revisar ?? 0),
    })),
  })));
  const filas: FilaStock[] = (prods ?? []).map((p) => ({ viene: viene.porProducto.get(p.id) ?? null, ...p, costo_actual: Number(p.costo_actual), precio_venta: p.precio_venta == null ? null : Number(p.precio_venta), stock_minimo: Number(p.stock_minimo), stock: mapa.get(p.id) ?? 0, vendidas: vendidas.get(p.id) ?? 0, compra: compras.get(p.id) ?? null, sinPagar: sinPagar.get(p.id) ?? null }));
  return <StockView nuevos={viene.nuevos} filas={filas} fallados={fallados} ventasLiquidacion={ventasLiquidacion} puedeEscribir={puedeEscribir} />;
}
export default function Page() {
  return <main className="flex min-w-0 flex-1 flex-col gap-4 overflow-auto p-6"><Suspense fallback={<Cargando ruta="/stock" />}><Datos /></Suspense></main>;
}
