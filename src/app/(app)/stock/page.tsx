import { Suspense } from "react";
import { Cargando } from "@/components/shell/cargando";
import { getContext } from "@/lib/auth";
import { cargarCapas, todo } from "@/lib/capas";
import { valuar } from "@/lib/valuacion";
import { cargarExistencias } from "@/lib/existencias";
import { fletePorUnidad, perdidaDe } from "@/lib/reclamos";
import type { Fallado } from "@/components/stock/no-vendible";
import { StockView, type Compra, type FilaStock } from "@/components/stock/stock-view";

async function Datos() {
  const { supabase, puedeEscribir } = await getContext();
  const [{ productos, nuevos }, ventas, controles, { data: ingresos }, capas] = await Promise.all([
    cargarExistencias(supabase),
    todo((d) => supabase.from("movimientos_stock").select("producto_id, cantidad").eq("tipo", "venta").order("id").range(d, d + 999)),
    todo((d) => supabase.from("controles_calidad")
      .select("id, descripcion, rechazadas, repuestas, en_fallado, motivo, reclamo, reintegro_monto, envio_devolucion, pedido_id, pedidos_compra(numero, estado, envio_proveedor, proveedores(nombre), pedido_items(cantidad, cantidad_recibida)), pedido_items(precio_unitario, color), reclamo_salidas(id, tipo, cantidad, monto, fecha, nota)")
      .not("reclamo", "is", null).order("id").range(d, d + 999)),
    supabase.from("movimientos_stock").select("producto_id, costo_unitario, pedido_items(precio_unitario, costo_neto_unitario, pedidos_compra(numero, estado, envio_proveedor, otros_cargos, subtotal_mercaderia, pedido_items(cantidad, cantidad_recibida)))")
      .eq("tipo", "ingreso_compra").not("pedido_item_id", "is", null).order("fecha", { ascending: false }),
    cargarCapas(supabase),
  ]);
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
  // Cada compra conserva su valor: de las unidades que quedan, cuántas costaron cuánto (se descuentan primero las más viejas).
  const tandas = new Map(capas.map((p) => [p.id, valuar(p.movimientos, "peps").capas.map((c) => ({ orden: c.orden, cantidad: c.cantidad, costo: c.costo }))]));
  const filas: FilaStock[] = productos.map((p) => ({ ...p, vendidas: vendidas.get(p.id) ?? 0, compra: compras.get(p.id) ?? null, tandas: tandas.get(p.id) ?? [] }));
  return <StockView nuevos={nuevos} filas={filas} fallados={fallados} puedeEscribir={puedeEscribir} />;
}
export default function Page() {
  return <main className="flex min-w-0 flex-1 flex-col gap-4 overflow-auto p-6"><Suspense fallback={<Cargando ruta="/stock" />}><Datos /></Suspense></main>;
}
