import { Suspense } from "react";
import { PipelineView } from "@/components/pipeline/pipeline-view";
import { Cargando } from "@/components/shell/cargando";
import { getContext } from "@/lib/auth";
import { recibidosVisibles } from "@/lib/tablero";
import { reglaDolar } from "@/lib/regla-dolar";
import { aLotes, marcasDePedidos } from "@/lib/saldo-favor";
import { formatPesos } from "@/lib/pesos";
import { pagoDeRuta } from "@/lib/orden-pago";

async function Datos() {
  const { supabase, puedeEscribir, orgNombre } = await getContext();
  const columnas = "id, numero, fecha, fecha_despacho, fecha_recepcion, correcciones, estado, total, envio_proveedor, otros_cargos, moneda, proveedor_id, proveedores(nombre, nombre_contacto, telefono, dolar_tipo, dolar_acordado), pedido_items(id, descripcion, color, cantidad, cantidad_recibida, movimientos_stock(id)), pagos(id, monto, estado, observaciones, fecha_pago, created_at, nota_credito_id, favor_origen)";
  // Todo lo abierto, y solo lo último recibido para que la columna no crezca sin fin.
  const [abiertos, recibidos, controles, saldos] = await Promise.all([
    supabase.from("pedidos_compra").select(columnas).in("estado", ["borrador", "confirmado", "en_camino"]).order("numero", { ascending: false }),
    supabase.from("pedidos_compra").select(columnas).eq("estado", "recibido").order("numero", { ascending: false }).limit(1000),
    supabase.from("controles_calidad").select("pedido_item_id, pedido_id, reclamo"),
    supabase.from("v_saldos_a_favor").select("*").gt("disponible", 0),
  ]);
  const { data: archivos } = await supabase.from("proveedor_documentos").select("storage_path").like("storage_path", "%/pago-%").limit(1000);
  const conRecibo = new Set((archivos ?? []).flatMap((a) => pagoDeRuta(a.storage_path) ?? []));
  const enControl = new Set((controles.data ?? []).map((c) => c.pedido_item_id));
  const marcas = marcasDePedidos(aLotes(saldos.data ?? []), (controles.data ?? []).filter((c) => c.reclamo === "abierto").map((c) => c.pedido_id), formatPesos);
  // Un recibido viejo sigue a la vista mientras deba plata o le falte pasar por control.
  const pendiente = (p: NonNullable<typeof recibidos.data>[number]) => marcas.has(p.id) || p.pagos.some((g) => g.estado === "pendiente")
    || p.pedido_items.some((i) => Number(i.cantidad_recibida ?? i.cantidad) > 0 && i.movimientos_stock.length === 0 && !enControl.has(i.id));
  const pedidos = [...(abiertos.data ?? []), ...recibidosVisibles(recibidos.data ?? [], pendiente, 15)];
  const cuentasUsd = new Map(await Promise.all(pedidos.filter((p) => p.moneda === "USD").map(async (p) => {
    const { data } = await supabase.rpc("estado_usd", { p_pedido: p.id });
    return [p.id, data ? { saldo: Number(data.saldo_usd), restoArs: Number(data.resto_ars) } : null] as const;
  })));
  const tarjetas = pedidos.map((p) => ({
    usd: cuentasUsd.get(p.id) ?? null,
    marcas: marcas.get(p.id) ?? [],
    dolar: reglaDolar(p.proveedores),
    despacho: p.fecha_despacho, llegada: p.fecha_recepcion, correcciones: p.correcciones,
    id: p.id, numero: p.numero, fecha: p.fecha, estado: p.estado, total: Number(p.total), envio: Number(p.envio_proveedor), otros: Number(p.otros_cargos),
    proveedorId: p.proveedor_id, proveedor: p.proveedores?.nombre ?? "—", contacto: p.proveedores?.nombre_contacto ?? "", telefono: p.proveedores?.telefono ?? null,
    movimientos: p.pagos.filter((m) => m.estado === "pagado").sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((m) => ({ id: m.id, monto: Number(m.monto), motivo: m.observaciones || "Pago", fecha: m.fecha_pago ?? m.created_at.slice(0, 10),
        // Lo descontado de un saldo a favor no movió plata: no hay recibo que pedir.
        recibo: conRecibo.has(m.id) || !!m.nota_credito_id || !!m.favor_origen })),
    porStockear: p.estado === "recibido" ? p.pedido_items.filter((i) => Number(i.cantidad_recibida ?? i.cantidad) > 0 && i.movimientos_stock.length === 0 && !enControl.has(i.id)).length : 0,
    items: p.pedido_items.map((i) => `${Number(i.cantidad).toLocaleString("es-AR")} × ${i.descripcion}${i.color ? ` (${i.color})` : ""}`),
  }));
  return <PipelineView tarjetas={tarjetas} empresa={orgNombre} puedeEscribir={puedeEscribir} />;
}

export default function Page() {
  return (
    <main className="flex min-w-0 flex-1 flex-col gap-4 overflow-auto p-6">
      <Suspense fallback={<Cargando ruta="/pipeline" />}><Datos /></Suspense>
    </main>
  );
}
