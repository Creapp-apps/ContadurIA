import { Suspense } from "react";
import { ControlView, type Control } from "@/components/control/control-view";
import { Cargando } from "@/components/shell/cargando";
import { getContext } from "@/lib/auth";

async function Datos() {
  const { supabase, puedeEscribir, orgNombre, orgId } = await getContext();
  const { data: org } = await supabase.from("organizations").select("cuit, domicilio, telefono").eq("id", orgId).maybeSingle();
  const { data } = await supabase.from("controles_calidad")
    .select("id, descripcion, cantidad, aprobadas, rechazadas, motivo, reclamo, reclamo_nota, pedidos_compra(numero, estado, proveedores(nombre, nombre_contacto, telefono)), pedido_items(precio_unitario, color)")
    .order("created_at");
  const controles: Control[] = (data ?? []).filter((c) => c.pedidos_compra && c.pedidos_compra.estado !== "anulado").map((c) => ({
    id: c.id, producto: c.descripcion, color: c.pedido_items?.color ?? null, precio: Number(c.pedido_items?.precio_unitario ?? 0),
    cantidad: Number(c.cantidad), sinRevisar: c.aprobadas == null, rechazadas: Number(c.rechazadas), motivo: c.motivo, reclamo: c.reclamo, nota: c.reclamo_nota,
    numero: c.pedidos_compra!.numero, proveedor: c.pedidos_compra!.proveedores?.nombre ?? "Proveedor",
    contacto: c.pedidos_compra!.proveedores?.nombre_contacto ?? "", telefono: c.pedidos_compra!.proveedores?.telefono ?? null,
  }));
  return <ControlView controles={controles} puedeEscribir={puedeEscribir} empresa={{ nombre: orgNombre, cuit: org?.cuit ?? null, domicilio: org?.domicilio ?? null, telefono: org?.telefono ?? null }} />;
}
export default function Page() {
  return <main className="flex min-w-0 flex-1 flex-col gap-4 overflow-auto p-6"><Suspense fallback={<Cargando ruta="/control" />}><Datos /></Suspense></main>;
}
