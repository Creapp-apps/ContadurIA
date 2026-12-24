import { Suspense } from "react";
import { Cargando } from "@/components/shell/cargando";
import { getContext } from "@/lib/auth";
import { StockView, type FilaStock } from "@/components/stock/stock-view";

async function Datos() {
  const { supabase, puedeEscribir } = await getContext();
  const [{ data: prods }, { data: stock }] = await Promise.all([
    supabase.from("productos").select("*").order("nombre"),
    supabase.from("v_stock_actual").select("producto_id, stock"),
  ]);
  const mapa = new Map((stock ?? []).map((s) => [s.producto_id, Number(s.stock)]));
  const filas: FilaStock[] = (prods ?? []).map((p) => ({ ...p, costo_actual: Number(p.costo_actual), precio_venta: p.precio_venta == null ? null : Number(p.precio_venta), stock_minimo: Number(p.stock_minimo), stock: mapa.get(p.id) ?? 0 }));
  return <StockView filas={filas} puedeEscribir={puedeEscribir} />;
}
export default function Page() {
  return <main className="flex min-w-0 flex-1 flex-col gap-4 overflow-auto p-6"><Suspense fallback={<Cargando ruta="/stock" />}><Datos /></Suspense></main>;
}
