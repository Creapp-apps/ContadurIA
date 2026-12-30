import { fletePorUnidad } from "@/lib/reclamos";
import { Suspense } from "react";
import { InformesView } from "@/components/informes/informes-view";
import { Cargando } from "@/components/shell/cargando";
import { getContext } from "@/lib/auth";
import { ivaContenido, type PedidoInforme, type Reclamo } from "@/lib/informes";
import { cargarCapas, todo } from "@/lib/capas";

async function Datos() {
  const { supabase, orgId, orgNombre } = await getContext();
  const [{ data: org }, pedidos, controles, stock] = await Promise.all([
    supabase.from("organizations").select("cuit, domicilio, telefono").eq("id", orgId).maybeSingle(),
    todo((d) => supabase.from("pedidos_compra")
      .select("id, numero, fecha, estado, total, envio_proveedor, otros_cargos, impuestos_adicionales, proveedor_id, proveedores(nombre), pedido_items(descripcion, cantidad, cantidad_recibida, precio_unitario, costo_neto_unitario, iva_alicuota, iva_recuperable), pagos(monto, estado)")
      .in("estado", ["confirmado", "en_camino", "recibido"]).order("id").range(d, d + 999)),
    todo((d) => supabase.from("controles_calidad").select("pedido_id, descripcion, cantidad, aprobadas, rechazadas, repuestas, motivo, reclamo, reintegro_monto, envio_devolucion, pedido_items(precio_unitario)").order("id").range(d, d + 999)),
    cargarCapas(supabase),
  ]);


  const reclamos = new Map<string, Reclamo[]>(), controladas = new Map<string, number>();
  const flete = new Map(pedidos.map((p) => [p.id, fletePorUnidad(Number(p.envio_proveedor), p.pedido_items)]));
  for (const c of controles) {
    if (c.aprobadas != null) controladas.set(c.pedido_id, (controladas.get(c.pedido_id) ?? 0) + Number(c.cantidad));
    if (!c.reclamo) continue;
    reclamos.set(c.pedido_id, [...(reclamos.get(c.pedido_id) ?? []), { pedidoId: c.pedido_id, producto: c.descripcion, unidades: Number(c.rechazadas), devuelto: c.reintegro_monto == null ? null : Number(c.reintegro_monto), envio: Number(c.envio_devolucion), flete: Math.round((Number(c.rechazadas) - Number(c.repuestas)) * (flete.get(c.pedido_id) ?? 0) * 100) / 100, importe: Math.round((Number(c.rechazadas) - (c.reclamo === "repuesto" ? 0 : Number(c.repuestas))) * Number(c.pedido_items?.precio_unitario ?? 0) * 100) / 100, estado: c.reclamo as Reclamo["estado"], motivo: c.motivo ?? "" }]);
  }
  const datos: PedidoInforme[] = pedidos.map((p) => ({
    id: p.id, numero: p.numero, fecha: p.fecha, estado: p.estado as PedidoInforme["estado"], proveedorId: p.proveedor_id, proveedor: p.proveedores?.nombre ?? "—",
    total: Number(p.total), envio: Number(p.envio_proveedor), otros: Number(p.otros_cargos) + Number(p.impuestos_adicionales),
    pagado: p.pagos.filter((g) => g.estado === "pagado").reduce((s, g) => s + Math.round(Number(g.monto) * 100), 0) / 100,
    items: p.pedido_items.map((i) => {
      const cantidad = Number(i.cantidad_recibida ?? i.cantidad);
      const bruto = Math.round(Number(i.precio_unitario) * cantidad * 100) / 100;
      return { producto: i.descripcion, cantidad, bruto, ivaNoRec: ivaContenido(bruto, Number(i.iva_alicuota), i.iva_recuperable), neto: Math.round(Number(i.costo_neto_unitario) * cantidad * 100) / 100 };
    }).filter((i) => i.cantidad > 0),
    reclamos: reclamos.get(p.id) ?? [], controladas: controladas.get(p.id) ?? 0,
  }));
  return <InformesView stock={stock} pedidos={datos} hoy={new Date().toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" })} empresa={{ nombre: orgNombre, cuit: org?.cuit ?? null, domicilio: org?.domicilio ?? null, telefono: org?.telefono ?? null }} />;
}
export default function Page() {
  return <main className="flex min-w-0 flex-1 flex-col gap-4 overflow-auto p-6"><Suspense fallback={<Cargando ruta="/informes" />}><Datos /></Suspense></main>;
}
