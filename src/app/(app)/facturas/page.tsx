import { Suspense } from "react";
import { FacturasView, type Compra, type Factura } from "@/components/facturas/facturas-view";
import { Cargando } from "@/components/shell/cargando";
import { getContext } from "@/lib/auth";
import { todo } from "@/lib/capas";
import { nombreComprobante } from "@/lib/comprobantes";
import { FACTURAS_LEGALES } from "@/lib/facturas";

export const maxDuration = 60; // la revisión con IA puede tardar

async function Datos() {
  const { supabase, puedeEscribir, orgNombre } = await getContext();
  const [pedidos, vinculos, comprobantes] = await Promise.all([
    todo((d) => supabase.from("pedidos_compra")
      .select("id, numero, fecha, fecha_recepcion, total, proveedor_id, proveedores(nombre, cuit, emite, nombre_contacto, telefono)")
      .eq("estado", "recibido").order("id").range(d, d + 999)),
    todo((d) => supabase.from("factura_pedido").select("pedido_id, comprobante_id").order("pedido_id").range(d, d + 999)),
    todo((d) => supabase.from("comprobantes").select("id, proveedor_id, tipo, punto_venta, numero, fecha, total").in("tipo", FACTURAS_LEGALES).order("id").range(d, d + 999)),
  ]);
  const facturas: Factura[] = comprobantes.map((c) => ({ id: c.id, proveedorId: c.proveedor_id, nombre: nombreComprobante(c.tipo, c.punto_venta, c.numero), fecha: c.fecha, total: Number(c.total) }))
    .sort((a, b) => b.fecha.localeCompare(a.fecha));
  const porPedido = new Map(vinculos.map((v) => [v.pedido_id, v.comprobante_id]));
  const porId = new Map(facturas.map((f) => [f.id, f]));
  const compras: Compra[] = pedidos.map((p) => ({
    id: p.id, numero: p.numero, fecha: p.fecha_recepcion ?? p.fecha, total: Number(p.total), proveedorId: p.proveedor_id,
    proveedor: p.proveedores?.nombre ?? "Proveedor", cuit: p.proveedores?.cuit ?? null, emite: p.proveedores?.emite ?? null,
    contacto: p.proveedores?.nombre_contacto ?? "", telefono: p.proveedores?.telefono ?? null,
    factura: porId.get(porPedido.get(p.id) ?? "") ?? null,
  })).sort((a, b) => a.fecha.localeCompare(b.fecha) || a.numero - b.numero);
  return <FacturasView compras={compras} facturas={facturas} empresa={orgNombre} puedeEscribir={puedeEscribir} hoy={new Date().toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" })} />;
}
export default function Page() {
  return <main className="flex min-w-0 flex-1 flex-col gap-4 overflow-auto p-6"><Suspense fallback={<Cargando ruta="/facturas" />}><Datos /></Suspense></main>;
}
