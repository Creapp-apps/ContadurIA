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
type Pago = { id: string; proveedor_id: string; pedido_id: string | null; comprobante: string | null; monto: number; estado: string; fecha_pago: string | null; fecha_vencimiento: string | null; observaciones: string | null };
type Factura = { id: string; nombre: string; total: number };
type Devolucion = { id: string; pedido_id: string; descripcion: string; monto: number; fecha: string; medio: string | null };

export const DESCUENTO = "Descuento en otra compra";
const r2 = (n: number) => Math.round(n * 100) / 100;

export function armarCuenta(pedidos: Pedido[], pagos: Pago[], facturas: Factura[], vinculos: { pedido_id: string; comprobante_id: string }[], devoluciones: Devolucion[], formato: (n: number) => string): Movimiento[] {
  const porId = new Map(pedidos.map((p) => [p.id, p]));
  const facturaDe = new Map(vinculos.map((v) => [v.pedido_id, facturas.find((f) => f.id === v.comprobante_id)]));
  // Una factura puede cubrir varias órdenes: se compara contra la suma de todas.
  const cubierto = new Map<string, number>();
  for (const v of vinculos) { const p = porId.get(v.pedido_id); if (p && p.estado !== "anulado") cubierto.set(v.comprobante_id, r2((cubierto.get(v.comprobante_id) ?? 0) + Number(p.total))); }
  const factura = (pedidoId: string): Movimiento["factura"] => {
    const f = facturaDe.get(pedidoId), p = porId.get(pedidoId);
    if (!p || p.estado === "anulado") return null;
    if (!f) return { nombre: null, aviso: p.estado === "recibido" ? "Falta factura" : "Todavía no llegó" };
    const suma = cubierto.get(f.id) ?? 0;
    return { nombre: f.nombre, aviso: Math.abs(suma - f.total) > 1 ? `No coincide: factura ${formato(f.total)}, compras ${formato(suma)}` : null };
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
    if (g.estado === "pagado") filas.push({ ...base, id: `p-${g.id}`, fecha: g.fecha_pago ?? "", tipo: "pago", detalle: `Pago${g.observaciones ? ` · ${g.observaciones}` : ""}${p?.estado === "anulado" ? " (orden anulada)" : ""}`, debe: 0, haber: Number(g.monto), factura: p ? factura(p.id) : null });
  }
  for (const d of devoluciones) {
    const p = porId.get(d.pedido_id);
    if (!p || p.estado === "anulado") continue;
    // Si vuelve como descuento queda a favor; si devolvieron la plata, entra y sale: no cambia el saldo.
    const aFavor = d.medio === DESCUENTO;
    filas.push({ id: `d-${d.id}`, proveedorId: p.proveedor_id, fecha: d.fecha, orden: p.numero, pedidoId: p.id, tipo: aFavor ? "credito" : "devolucion",
      detalle: aFavor ? `Descuento a favor por ${d.descripcion}` : `Te devolvieron ${formato(d.monto)} por ${d.descripcion}${d.medio ? ` (${d.medio.toLowerCase()})` : ""}`, debe: 0, haber: aFavor ? d.monto : 0, factura: null });
  }

  const orden = { compra: 0, gasto: 1, pago: 2, credito: 3, devolucion: 4 };
  const saldos = new Map<string, number>();
  return filas.sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.orden ?? 0) - (b.orden ?? 0) || orden[a.tipo] - orden[b.tipo])
    .map((f) => { const saldo = r2((saldos.get(f.proveedorId) ?? 0) + f.debe - f.haber); saldos.set(f.proveedorId, saldo); return { ...f, saldo }; });
}
