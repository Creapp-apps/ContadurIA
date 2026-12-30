import { Suspense } from "react";
import { CuentasView } from "@/components/cuentas/cuentas-view";
import { Cargando } from "@/components/shell/cargando";
import { getContext } from "@/lib/auth";
import { todo } from "@/lib/capas";
import { nombreComprobante } from "@/lib/comprobantes";
import { armarCuenta, armarSaldos } from "@/lib/cuenta";
import { FACTURAS_LEGALES } from "@/lib/facturas";
import { formatPesos } from "@/lib/pesos";
import { aLotes } from "@/lib/saldo-favor";
import { chipsDeMovimiento, devolucionDeRuta, pagoDeRuta } from "@/lib/orden-pago";

export const maxDuration = 60; // la revisión con IA puede tardar

async function Datos() {
  const { supabase, puedeEscribir } = await getContext();
  const [proveedores, pedidos, pagos, vinculos, comprobantes, controles, cierres, notasCredito, saldosFavor, cubiertos] = await Promise.all([
    todo((d) => supabase.from("proveedores").select("id, nombre").order("nombre").order("id").range(d, d + 999)),
    todo((d) => supabase.from("pedidos_compra").select("id, numero, fecha, total, estado, proveedor_id").order("id").range(d, d + 999)),
    todo((d) => supabase.from("pagos").select("id, proveedor_id, pedido_id, comprobante, monto, estado, fecha_pago, fecha_vencimiento, observaciones, nota_credito_id, favor_tipo, favor_origen").neq("estado", "anulado").order("id").range(d, d + 999)),
    todo((d) => supabase.from("factura_pedido").select("pedido_id, comprobante_id").order("pedido_id").range(d, d + 999)),
    todo((d) => supabase.from("comprobantes").select("id, tipo, punto_venta, numero, total").in("tipo", FACTURAS_LEGALES).order("id").range(d, d + 999)),
    todo((d) => supabase.from("controles_calidad").select("id, pedido_id, descripcion, rechazadas, repuestas, reintegro_monto, reintegro_fecha, reintegro_medio").eq("reclamo", "reintegrado").order("id").range(d, d + 999)),
    todo((d) => supabase.from("factura_cierres").select("pedido_id, nota, facturado, comprado").order("pedido_id").range(d, d + 999)),
    todo((d) => supabase.from("comprobantes").select("id, proveedor_id, punto_venta, numero, fecha, total, created_at").eq("tipo", "nota_credito").gt("total", 0).order("id").range(d, d + 999)),
    todo((d) => supabase.from("v_saldos_a_favor").select("*").order("origen_id").range(d, d + 999)),
    todo((d) => supabase.from("nota_cubre").select("tipo, origen_id").order("origen_id").range(d, d + 999)),
  ]);
  // Qué pagos ya tienen su recibo guardado.
  const recibos = await todo((d) => supabase.from("proveedor_documentos").select("storage_path").like("storage_path", "%/pago-%").order("id").range(d, d + 999));
  const conRecibo = new Set(recibos.flatMap((r) => pagoDeRuta(r.storage_path) ?? []));
  const devueltos = await todo((d) => supabase.from("proveedor_documentos").select("storage_path").like("storage_path", "%/devolucion-%").order("id").range(d, d + 999));
  const adjuntos = new Map<string, number>();
  for (const r of devueltos) { const id = devolucionDeRuta(r.storage_path); if (id) adjuntos.set(id, (adjuntos.get(id) ?? 0) + 1); }
  const lotes = aLotes(saldosFavor);
  // Una nota que documenta un faltante vale menos (el pedido ya se achicó) y la de un reclamo lo reemplaza.
  const valor = new Map(lotes.filter((l) => l.tipo === "nota").map((l) => [l.origen_id, l.total]));
  const conNota = new Set(cubiertos.filter((c) => c.tipo === "reclamo").map((c) => c.origen_id));
  const notas = notasCredito.map((n) => ({ id: n.id, proveedor_id: n.proveedor_id!, nombre: nombreComprobante("nota_credito", n.punto_venta, n.numero), total: valor.get(n.id) ?? 0, fecha: n.fecha ?? n.created_at.slice(0, 10) })).filter((n) => n.total > 0);
  const filasPago = pagos.map((p) => ({ ...p, proveedor_id: p.proveedor_id!, monto: Number(p.monto) }));
  const filasPedido = pedidos.map((p) => ({ ...p, total: Number(p.total) }));
  const movimientos = armarCuenta(
    filasPedido,
    filasPago,
    comprobantes.map((c) => ({ id: c.id, nombre: nombreComprobante(c.tipo, c.punto_venta, c.numero), total: Number(c.total) })),
    vinculos,
    controles.filter((c) => c.reintegro_monto != null && !conNota.has(c.id)).map((c) => ({ id: c.id, pedido_id: c.pedido_id, descripcion: c.descripcion, cantidad: Number(c.rechazadas) - Number(c.repuestas), monto: Number(c.reintegro_monto), fecha: c.reintegro_fecha!, medio: c.reintegro_medio })),
    cierres.map((c) => ({ ...c, facturado: Number(c.facturado), comprado: Number(c.comprado) })),
    formatPesos,
    notas,
  );
  const legales = new Set(comprobantes.map((c) => c.id));
  const chips = Object.fromEntries(movimientos.filter((m) => m.tipo === "compra" || m.tipo === "pago" || m.tipo === "gasto" || m.tipo === "devolucion").map((m) => {
    const pagoId = m.tipo === "pago" || m.tipo === "gasto" ? m.id.slice(2) : null;
    const propios = pagoId
      ? filasPago.filter((g) => g.id === pagoId && g.estado === "pagado").map((g) => g.id)
      : filasPago.filter((g) => g.pedido_id === m.pedidoId && g.estado === "pagado" && !g.nota_credito_id && !g.favor_origen).map((g) => g.id);
    return [m.id, chipsDeMovimiento(m.tipo, { comprobantes: adjuntos.get(m.id.slice(2)), pedido: !!m.pedidoId, facturas: vinculos.filter((v) => v.pedido_id === m.pedidoId && legales.has(v.comprobante_id)).length, pagos: propios, conRecibo })];
  }));
  return <CuentasView chips={chips} proveedores={proveedores} movimientos={movimientos} saldos={armarSaldos(lotes, filasPago, filasPedido)} lotes={lotes} puedeEscribir={puedeEscribir} />;
}
export default function Page() {
  return <main className="flex min-w-0 flex-1 flex-col gap-4 overflow-auto p-6"><Suspense fallback={<Cargando ruta="/cuentas" />}><Datos /></Suspense></main>;
}
