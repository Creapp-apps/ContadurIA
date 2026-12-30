import { Suspense } from "react";
import { ControlView, type Control } from "@/components/control/control-view";
import { Cargando } from "@/components/shell/cargando";
import { getContext } from "@/lib/auth";

async function Datos() {
  const { supabase, puedeEscribir } = await getContext();
  const { data } = await supabase.from("controles_calidad")
    .select("id, descripcion, cantidad, aprobadas, rechazadas, motivo, reclamo, reclamo_nota, reposicion_por_revisar, reposicion_fecha, pedidos_compra(numero, estado, fecha, fecha_recepcion, proveedores(nombre, nombre_contacto, telefono)), pedido_items(precio_unitario, color)")
    .order("created_at");
  const originales: Control[] = (data ?? []).filter((c) => c.pedidos_compra && c.pedidos_compra.estado !== "anulado").map((c) => ({
    id: c.id, producto: c.descripcion, color: c.pedido_items?.color ?? null, precio: Number(c.pedido_items?.precio_unitario ?? 0),
    cantidad: Number(c.cantidad), sinRevisar: c.aprobadas == null, rechazadas: Number(c.rechazadas), motivo: c.motivo, reclamo: c.reclamo, nota: c.reclamo_nota,
    numero: c.pedidos_compra!.numero, desde: c.pedidos_compra!.fecha_recepcion ?? c.pedidos_compra!.fecha, proveedor: c.pedidos_compra!.proveedores?.nombre ?? "Proveedor",
    contacto: c.pedidos_compra!.proveedores?.nombre_contacto ?? "", telefono: c.pedidos_compra!.proveedores?.telefono ?? null,
  }));
  // Lo que el proveedor repuso vuelve a la lista de «Por controlar».
  const porRevisar = new Map((data ?? []).filter((c) => Number(c.reposicion_por_revisar) > 0).map((c) => [c.id, c]));
  const controles = [...originales, ...originales.flatMap((c) => {
    const r = porRevisar.get(c.id);
    return r ? [{ ...c, cantidad: Number(r.reposicion_por_revisar), sinRevisar: true, reclamo: null, desde: r.reposicion_fecha ?? c.desde, reposicion: true }] : [];
  })];
  return <ControlView controles={controles} puedeEscribir={puedeEscribir} />;
}
export default function Page() {
  return <main className="flex min-w-0 flex-1 flex-col gap-4 overflow-auto p-6"><Suspense fallback={<Cargando ruta="/control" />}><Datos /></Suspense></main>;
}
