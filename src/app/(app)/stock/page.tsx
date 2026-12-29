import { Suspense } from "react";
import { Cargando } from "@/components/shell/cargando";
import { getContext } from "@/lib/auth";
import { cargarCapas, todo } from "@/lib/capas";
import { valuar } from "@/lib/valuacion";
import { StockView, type Compra, type FilaStock } from "@/components/stock/stock-view";

async function Datos() {
  const { supabase, puedeEscribir } = await getContext();
  const [{ data: prods }, { data: stock }, { data: ingresos }, capas, pedidos, ventas] = await Promise.all([
    supabase.from("productos").select("*").order("nombre"),
    supabase.from("v_stock_actual").select("producto_id, stock"),
    supabase.from("movimientos_stock").select("producto_id, costo_unitario, pedido_items(precio_unitario, costo_neto_unitario, pedidos_compra(numero, estado, envio_proveedor, otros_cargos, subtotal_mercaderia, pedido_items(cantidad, cantidad_recibida)))")
      .eq("tipo", "ingreso_compra").not("pedido_item_id", "is", null).order("fecha", { ascending: false }),
    cargarCapas(supabase),
    todo((d) => supabase.from("pedidos_compra").select("numero, total, pagos(monto, estado)").neq("estado", "anulado").order("id").range(d, d + 999)),
    todo((d) => supabase.from("movimientos_stock").select("producto_id, cantidad").eq("tipo", "venta").order("id").range(d, d + 999)),
  ]);
  // Las ventas restan; una anulada devuelve lo que había restado, así que la suma ya queda neta.
  const vendidas = new Map<string, number>();
  for (const v of ventas) vendidas.set(v.producto_id, Math.round(((vendidas.get(v.producto_id) ?? 0) - Number(v.cantidad)) * 1000) / 1000);
  // Qué parte de cada compra falta pagar (0 a 1).
  const debe = new Map<number, number>();
  for (const p of pedidos) {
    const saldo = Number(p.total) - p.pagos.filter((g) => g.estado === "pagado").reduce((s, g) => s + Number(g.monto), 0);
    if (saldo > 0.01) debe.set(p.numero, Math.min(1, saldo / Number(p.total)));
  }
  // De lo que sigue en stock (PEPS: primero sale lo más viejo), cuánto viene de compras sin terminar de pagar.
  const sinPagar = new Map<string, { unidades: number; valor: number }>();
  for (const p of capas) {
    for (const c of valuar(p.movimientos, "peps").capas) {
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
  const filas: FilaStock[] = (prods ?? []).map((p) => ({ ...p, costo_actual: Number(p.costo_actual), precio_venta: p.precio_venta == null ? null : Number(p.precio_venta), stock_minimo: Number(p.stock_minimo), stock: mapa.get(p.id) ?? 0, vendidas: vendidas.get(p.id) ?? 0, compra: compras.get(p.id) ?? null, sinPagar: sinPagar.get(p.id) ?? null }));
  return <StockView filas={filas} puedeEscribir={puedeEscribir} />;
}
export default function Page() {
  return <main className="flex min-w-0 flex-1 flex-col gap-4 overflow-auto p-6"><Suspense fallback={<Cargando ruta="/stock" />}><Datos /></Suspense></main>;
}
