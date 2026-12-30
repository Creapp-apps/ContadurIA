import { Suspense } from "react";
import { Cargando } from "@/components/shell/cargando";
import { dolarDe } from "@/lib/dolar";
import { CASA, cotizacionDe, reglaDolar, type TipoDolar } from "@/lib/regla-dolar";
import { getContext } from "@/lib/auth";
import { CostosView } from "@/components/costos/costos-view";
import type { Compra } from "@/components/costos/historial-compras";
import { precioFinal, reglaIva, REGLA_SIN_DATOS } from "@/lib/iva";
import { compararReposicion, type DeLista, type Pagado } from "@/lib/reposicion";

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
  // Pedidos recibidos, de a páginas: Supabase corta en 1000 filas y los totales por mes quedarían incompletos.
  const compras: Compra[] = [];
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await supabase.from("pedidos_compra").select("id, numero, fecha, fecha_recepcion, total, proveedor_id, proveedores(nombre)")
      .eq("estado", "recibido").order("fecha_recepcion", { ascending: false }).order("id").range(desde, desde + 999);
    if (error) throw new Error("No pudimos leer el historial de compras.");
    compras.push(...data.map((p) => ({ id: p.id, numero: p.numero, fecha: p.fecha_recepcion ?? p.fecha, total: Number(p.total), proveedorId: p.proveedor_id, proveedor: p.proveedores?.nombre ?? "—" })));
    if (data.length < 1000) break;
  }
  const pagados: Pagado[] = [];
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await supabase.from("pedido_items")
      .select("codigo_proveedor, descripcion, precio_unitario, cantidad, cantidad_recibida, pedidos_compra!inner(id, numero, fecha, fecha_recepcion, estado, proveedor_id, proveedores(nombre))")
      .eq("pedidos_compra.estado", "recibido").order("id").range(desde, desde + 999);
    if (error) throw new Error("No pudimos leer el historial de compras.");
    for (const i of data) {
      const p = i.pedidos_compra;
      if (Number(i.cantidad_recibida ?? i.cantidad) > 0)
        pagados.push({ proveedorId: p.proveedor_id, proveedor: p.proveedores?.nombre ?? "—", codigo: i.codigo_proveedor, producto: i.descripcion, precio: Number(i.precio_unitario), fecha: p.fecha_recepcion ?? p.fecha, pedidoId: p.id, orden: p.numero });
    }
    if (data.length < 1000) break;
  }
  const lista_precios: DeLista[] = [];
  const [blue, oficial, mep] = await Promise.all([dolarDe(CASA.blue), dolarDe(CASA.oficial), dolarDe(CASA.mep)]);
  const venta: Record<TipoDolar, number | null> = { blue: blue?.venta ?? null, oficial: oficial?.venta ?? null, mep: mep?.venta ?? null, acordado: null };
  const dolarDelProveedor = (p: Parameters<typeof reglaDolar>[0]) => { const r = reglaDolar(p); return cotizacionDe(r, venta[r.tipo]); };
  const cambios = new Map<string, string>(); // precio_id → último cambio
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await supabase.from("proveedor_precios_historial").select("precio_id, created_at").order("created_at").order("id").range(desde, desde + 999);
    if (error) throw new Error("No pudimos leer las listas de precios.");
    data.forEach((c) => cambios.set(c.precio_id, c.created_at));
    if (data.length < 1000) break;
  }
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await supabase.from("proveedor_precios").select("id, proveedor_id, codigo, producto, precio, incluye_iva, iva_alicuota, created_at, proveedores(condicion_iva, campos_extra, emite, cotiza_usd, dolar_tipo, dolar_acordado)").order("id").range(desde, desde + 999);
    if (error) throw new Error("No pudimos leer las listas de precios.");
    lista_precios.push(...data.filter((l) => !l.proveedores?.cotiza_usd || dolarDelProveedor(l.proveedores)).map((l) => ({ proveedorId: l.proveedor_id, codigo: l.codigo, producto: l.producto, precio: precioFinal(l, l.proveedores ? reglaIva(l.proveedores) : REGLA_SIN_DATOS) * (l.proveedores?.cotiza_usd ? dolarDelProveedor(l.proveedores)! : 1), vigenteDesde: cambios.get(l.id) ?? l.created_at })));
    if (data.length < 1000) break;
  }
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
  return <CostosView recetas={lista} productos={productos} historial={hist} compras={compras} reposicion={compararReposicion(pagados, lista_precios)} puedeEscribir={puedeEscribir} />;
}
export default function Page() {
  return <main className="flex min-w-0 flex-1 flex-col gap-4 overflow-auto p-6"><Suspense fallback={<Cargando ruta="/costos" />}><Datos /></Suspense></main>;
}
