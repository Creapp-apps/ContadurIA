import { estadoFactura, grupos, type Cierre } from "./facturacion";
import { detalleLote, type Lote } from "./saldo-favor";

/** Cuenta corriente de proveedores: Debe = lo que se compra, Haber = lo que se paga. Saldo positivo: les debemos. */
export type Movimiento = {
  id: string; proveedorId: string; fecha: string; orden: number | null; pedidoId: string | null;
  tipo: "compra" | "pago" | "gasto" | "credito" | "devolucion";
  detalle: string; debe: number; haber: number;
  /** null: no corresponde factura. */
  factura: { nombre: string | null; aviso: string | null } | null;
  saldo: number;
};
type Pedido = { id: string; numero: number; fecha: string; total: number; estado: string; proveedor_id: string };
type Pago = { id: string; proveedor_id: string; pedido_id: string | null; comprobante: string | null; monto: number; estado: string; fecha_pago: string | null; fecha_vencimiento: string | null; observaciones: string | null; nota_credito_id?: string | null; favor_tipo?: string | null; favor_origen?: string | null };
export type Nota = { id: string; proveedor_id: string; nombre: string; total: number; fecha: string };
type Factura = { id: string; nombre: string; total: number };
type Devolucion = { id: string; pedido_id: string; cantidad?: number; descripcion: string; monto: number; fecha: string; medio: string | null };

export const DESCUENTO = "Descuento en otra compra";
const r2 = (n: number) => Math.round(n * 100) / 100;

export function armarCuenta(pedidos: Pedido[], pagos: Pago[], facturas: Factura[], vinculos: { pedido_id: string; comprobante_id: string }[], devoluciones: Devolucion[], cierres: Cierre[], formato: (n: number) => string, notas: Nota[] = []): Movimiento[] {
  const porId = new Map(pedidos.map((p) => [p.id, p]));
  const vigentes = pedidos.filter((p) => p.estado !== "anulado");
  const mapa = grupos(vigentes, facturas, vinculos);
  const factura = (pedidoId: string): Movimiento["factura"] => {
    const p = porId.get(pedidoId), g = mapa.get(pedidoId);
    if (!p || !g) return null;
    const nombre = vinculos.filter((v) => v.pedido_id === pedidoId).flatMap((v) => facturas.find((f) => f.id === v.comprobante_id)?.nombre ?? []).join(", ") || null;
    const estado = estadoFactura(g, cierres.find((c) => c.pedido_id === pedidoId));
    return { nombre, aviso: estado === "sin" ? (p.estado === "recibido" ? "Falta factura" : "Todavía no llegó") : estado === "falta" ? `Falta facturar ${formato(g.falta)}` : estado === "sobra" ? `Facturado de más: ${formato(-g.falta)}` : estado === "aceptada" ? "Aceptada con diferencia" : null };
  };

  const filas: Omit<Movimiento, "saldo">[] = [];
  for (const p of pedidos) {
    if (!["confirmado", "en_camino", "recibido"].includes(p.estado) || Number(p.total) <= 0) continue;
    filas.push({ id: `c-${p.id}`, proveedorId: p.proveedor_id, fecha: p.fecha, orden: p.numero, pedidoId: p.id, tipo: "compra", detalle: "Compra", debe: Number(p.total), haber: 0, factura: factura(p.id) });
  }
  for (const g of pagos) {
    const p = g.pedido_id ? porId.get(g.pedido_id) : null;
    const base = { proveedorId: g.proveedor_id, orden: p?.numero ?? null, pedidoId: p?.id ?? null };
    // Un gasto cargado a mano (sin orden) es deuda desde que se carga; lo pendiente de una orden ya está en la compra.
    if (!g.pedido_id && g.estado !== "anulado") filas.push({ ...base, id: `g-${g.id}`, fecha: g.fecha_vencimiento ?? g.fecha_pago ?? "", tipo: "gasto", detalle: g.comprobante || "Gasto sin orden", debe: Number(g.monto), haber: 0, factura: null });
    // Lo descontado de un saldo a favor ya cuenta en lo que lo originó (la nota, el reclamo o el pago).
    if (g.estado === "pagado" && !g.nota_credito_id && !g.favor_origen) filas.push({ ...base, id: `p-${g.id}`, fecha: g.fecha_pago ?? "", tipo: "pago", detalle: `Pago${g.observaciones ? ` · ${g.observaciones}` : ""}${p?.estado === "anulado" ? " (orden anulada)" : ""}`, debe: 0, haber: Number(g.monto), factura: p ? factura(p.id) : null });
  }
  for (const d of devoluciones) {
    const que = d.cantidad ? `${d.cantidad.toLocaleString("es-AR")} × ${d.descripcion}` : d.descripcion;
    const p = porId.get(d.pedido_id);
    if (!p) continue;
    if (p.estado === "anulado") {
      // La compra ya no está y el pago queda a favor: lo que devolvieron en plata hay que descontarlo de ese favor.
      if (d.medio !== DESCUENTO) filas.push({ id: `d-${d.id}`, proveedorId: p.proveedor_id, fecha: d.fecha, orden: p.numero, pedidoId: p.id, tipo: "devolucion", detalle: `Te devolvieron ${formato(d.monto)} por ${que} (orden anulada)`, debe: d.monto, haber: 0, factura: null });
      continue;
    }
    // Si vuelve como descuento queda a favor; si devolvieron la plata, entra y sale: no cambia el saldo.
    const aFavor = d.medio === DESCUENTO;
    filas.push({ id: `d-${d.id}`, proveedorId: p.proveedor_id, fecha: d.fecha, orden: p.numero, pedidoId: p.id, tipo: aFavor ? "credito" : "devolucion",
      detalle: aFavor ? `Descuento a favor por ${que}` : `Te devolvieron ${formato(d.monto)} por ${que}${d.medio ? ` (${d.medio.toLowerCase()})` : ""}`, debe: 0, haber: aFavor ? d.monto : 0, factura: null });
  }

  for (const n of notas) filas.push({ id: `n-${n.id}`, proveedorId: n.proveedor_id, fecha: n.fecha, orden: null, pedidoId: null, tipo: "credito", detalle: n.nombre, debe: 0, haber: n.total, factura: null });

  const orden = { compra: 0, gasto: 1, pago: 2, credito: 3, devolucion: 4 };
  const saldos = new Map<string, number>();
  return filas.sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.orden ?? 0) - (b.orden ?? 0) || orden[a.tipo] - orden[b.tipo])
    .map((f) => { const saldo = r2((saldos.get(f.proveedorId) ?? 0) + f.debe - f.haber); saldos.set(f.proveedorId, saldo); return { ...f, saldo }; });
}

export type MovimientoSaldo = { id: string; proveedorId: string; fecha: string; detalle: string; monto: number; disponible: number };

/** Cada origen de saldo suma y cada descuento lo usa. `disponible` es lo que queda del proveedor después de cada movimiento. */
export function armarSaldos(lotes: Lote[], pagos: Pago[], pedidos: Pedido[]): MovimientoSaldo[] {
  const porId = new Map(pedidos.map((p) => [p.id, p]));
  const filas = [
    ...lotes.map((l) => ({ id: `${l.tipo}-${l.origen_id}`, proveedorId: l.proveedor_id, fecha: l.fecha, detalle: detalleLote(l), monto: Math.max(l.total, l.usado) })),
    ...pagos.filter((g) => (g.nota_credito_id || g.favor_origen) && g.estado === "pagado" && porId.get(g.pedido_id ?? "")?.estado !== "anulado").map((g) => {
      const p = porId.get(g.pedido_id ?? "");
      return { id: `a-${g.id}`, proveedorId: g.proveedor_id, fecha: g.fecha_pago ?? "", detalle: p ? `Descontado en la orden #${String(p.numero).padStart(5, "0")}` : `Descontado en ${g.comprobante || "un gasto"}`, monto: -g.monto };
    }),
  ];
  const queda = new Map<string, number>();
  // Mismo día: primero entra el saldo y después se usa.
  return filas.sort((a, b) => a.fecha.localeCompare(b.fecha) || Math.sign(b.monto) - Math.sign(a.monto))
    .map((f) => { const disponible = r2((queda.get(f.proveedorId) ?? 0) + f.monto); queda.set(f.proveedorId, disponible); return { ...f, disponible }; });
}
