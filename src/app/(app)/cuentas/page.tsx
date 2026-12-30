import { Suspense } from "react";
import { CuentasView } from "@/components/cuentas/cuentas-view";
import { Cargando } from "@/components/shell/cargando";
import { getContext } from "@/lib/auth";
import { todo } from "@/lib/capas";
import { nombreComprobante } from "@/lib/comprobantes";
import { armarCuenta } from "@/lib/cuenta";
import { FACTURAS_LEGALES } from "@/lib/facturas";
import { formatPesos } from "@/lib/pesos";

export const maxDuration = 60; // la revisión con IA puede tardar

async function Datos() {
  const { supabase, puedeEscribir } = await getContext();
  const [proveedores, pedidos, pagos, vinculos, comprobantes, controles, cierres] = await Promise.all([
    todo((d) => supabase.from("proveedores").select("id, nombre").order("nombre").order("id").range(d, d + 999)),
    todo((d) => supabase.from("pedidos_compra").select("id, numero, fecha, total, estado, proveedor_id").order("id").range(d, d + 999)),
    todo((d) => supabase.from("pagos").select("id, proveedor_id, pedido_id, comprobante, monto, estado, fecha_pago, fecha_vencimiento, observaciones").neq("estado", "anulado").order("id").range(d, d + 999)),
    todo((d) => supabase.from("factura_pedido").select("pedido_id, comprobante_id").order("pedido_id").range(d, d + 999)),
    todo((d) => supabase.from("comprobantes").select("id, tipo, punto_venta, numero, total").in("tipo", FACTURAS_LEGALES).order("id").range(d, d + 999)),
    todo((d) => supabase.from("controles_calidad").select("id, pedido_id, descripcion, reintegro_monto, reintegro_fecha, reintegro_medio").eq("reclamo", "reintegrado").order("id").range(d, d + 999)),
    todo((d) => supabase.from("factura_cierres").select("pedido_id, nota, facturado, comprado").order("pedido_id").range(d, d + 999)),
  ]);
  const movimientos = armarCuenta(
    pedidos.map((p) => ({ ...p, total: Number(p.total) })),
    pagos.map((p) => ({ ...p, proveedor_id: p.proveedor_id!, monto: Number(p.monto) })),
    comprobantes.map((c) => ({ id: c.id, nombre: nombreComprobante(c.tipo, c.punto_venta, c.numero), total: Number(c.total) })),
    vinculos,
    controles.filter((c) => c.reintegro_monto != null).map((c) => ({ id: c.id, pedido_id: c.pedido_id, descripcion: c.descripcion, monto: Number(c.reintegro_monto), fecha: c.reintegro_fecha!, medio: c.reintegro_medio })),
    cierres.map((c) => ({ ...c, facturado: Number(c.facturado), comprado: Number(c.comprado) })),
    formatPesos,
  );
  return <CuentasView proveedores={proveedores} movimientos={movimientos} puedeEscribir={puedeEscribir} />;
}
export default function Page() {
  return <main className="flex min-w-0 flex-1 flex-col gap-4 overflow-auto p-6"><Suspense fallback={<Cargando ruta="/cuentas" />}><Datos /></Suspense></main>;
}
