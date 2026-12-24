import { Suspense } from "react";
import { Cargando } from "@/components/shell/cargando";
import { getContext } from "@/lib/auth";
import { CostosView } from "@/components/costos/costos-view";

async function Datos() {
  const { supabase, puedeEscribir } = await getContext();
  const [{ data: recetas }, { data: items }, { data: extras }, { data: costos }, { data: prods }, { data: ordenes }] = await Promise.all([
    supabase.from("recetas").select("*").order("nombre"),
    supabase.from("receta_items").select("*").order("id"),
    supabase.from("receta_costos").select("*").order("id"),
    supabase.from("v_costo_receta").select("*"),
    supabase.from("productos").select("id, sku, nombre, tipo, unidad, costo_actual, precio_venta, activo").order("nombre"),
    supabase.from("ordenes_produccion").select("id, receta_id, fecha, cantidad, costo_unitario, costo_total, estado").order("created_at", { ascending: false }).limit(10),
  ]);
  const costoDe = new Map((costos ?? []).map((c) => [c.receta_id, c]));
  const prodDe = new Map((prods ?? []).map((p) => [p.id, p]));
  const lista = (recetas ?? []).map((r) => {
    const c = costoDe.get(r.id), pr = prodDe.get(r.producto_id);
    return {
      id: r.id, nombre: r.nombre, activa: r.activa, producto_id: r.producto_id, producto: pr?.nombre ?? "—",
      precio_venta: pr?.precio_venta == null ? null : Number(pr.precio_venta),
      costo_insumos: Number(c?.costo_insumos ?? 0), costo_adicional: Number(c?.costo_adicional ?? 0), costo_unitario: Number(c?.costo_unitario ?? 0),
      items: (items ?? []).filter((i) => i.receta_id === r.id).map((i) => ({ insumo_id: i.insumo_id, cantidad: Number(i.cantidad_por_unidad), merma: Number(i.merma_pct), nombre: prodDe.get(i.insumo_id)?.nombre ?? "—", unidad: prodDe.get(i.insumo_id)?.unidad ?? "", costo: Number(prodDe.get(i.insumo_id)?.costo_actual ?? 0) })),
      extras: (extras ?? []).filter((e) => e.receta_id === r.id).map((e) => ({ tipo: e.tipo, descripcion: e.descripcion ?? "", monto: Number(e.monto_por_unidad) })),
    };
  });
  const productos = (prods ?? []).filter((p) => p.activo).map((p) => ({ id: p.id, nombre: p.nombre, tipo: p.tipo, unidad: p.unidad }));
  const hist = (ordenes ?? []).map((o) => ({ id: o.id, receta: recetas?.find((r) => r.id === o.receta_id)?.nombre ?? "—", fecha: o.fecha, cantidad: Number(o.cantidad), costo_unitario: Number(o.costo_unitario ?? 0), costo_total: Number(o.costo_total ?? 0) }));
  return <CostosView recetas={lista} productos={productos} historial={hist} puedeEscribir={puedeEscribir} />;
}
export default function Page() {
  return <main className="flex min-w-0 flex-1 flex-col gap-4 overflow-auto p-6"><Suspense fallback={<Cargando ruta="/costos" />}><Datos /></Suspense></main>;
}
