// Cálculos de "Informes de compras". Puro: la pantalla, el PDF y el Excel salen de acá, así dicen lo mismo.
export type LineaCompra = { producto: string; cantidad: number; bruto: number; neto: number; ivaNoRec?: number };

/** IVA que va dentro del precio de una compra sin crédito fiscal. Ya es parte del costo: solo se informa. */
export const ivaContenido = (bruto: number, alicuota: number, recuperable: boolean) =>
  recuperable || !(alicuota > 0) ? 0 : Math.round((bruto - (bruto * 100) / (100 + alicuota)) * 100) / 100;
import { perdidaDe } from "./reclamos";
export type Reclamo = { pedidoId: string; producto: string; unidades: number; importe: number; estado: "abierto" | "repuesto" | "reintegrado" | "perdida"; motivo: string; devuelto: number | null; flete?: number; envio: number };
export type PedidoInforme = {
  id: string; numero: number; fecha: string; estado: "confirmado" | "en_camino" | "recibido"; proveedorId: string; proveedor: string;
  total: number; envio: number; otros: number; pagado: number; items: LineaCompra[]; reclamos: Reclamo[]; controladas: number;
};

const r2 = (n: number) => Math.round(n * 100) / 100;
const suma = <T>(l: T[], f: (x: T) => number) => r2(l.reduce((s, x) => s + f(x), 0));

/** Total = mercadería sin IVA + IVA + envío + otros. La mercadería absorbe el redondeo para que siempre cierre. */
export function partes(p: PedidoInforme) {
  const iva = suma(p.items, (i) => i.bruto - i.neto);
  return { neto: r2(p.total - iva - p.envio - p.otros), iva, envio: p.envio, otros: p.otros };
}

export function resumir(pedidos: PedidoInforme[]) {
  const desglose = pedidos.map((p) => ({ p, ...partes(p), saldo: Math.max(0, r2(p.total - p.pagado)), unidades: suma(p.items, (i) => i.cantidad) }));
  const total = suma(pedidos, (p) => p.total), neto = suma(desglose, (d) => d.neto), envio = suma(pedidos, (p) => p.envio);
  const reclamos = pedidos.flatMap((p) => p.reclamos);
  const de = (e: Reclamo["estado"]) => suma(reclamos.filter((x) => x.estado === e), (x) => x.importe);
  const falladas = suma(reclamos, (x) => x.unidades), controladas = suma(pedidos, (p) => p.controladas);

  const porMes = new Map<string, { mes: string; neto: number; envio: number; iva: number; otros: number; total: number; pedidos: number }>();
  const porProveedor = new Map<string, { id: string; proveedor: string; total: number; envio: number; pendiente: number; pedidos: number; unidades: number; falladas: number; perdido: number }>();
  const porProducto = new Map<string, { producto: string; unidades: number; neto: number; iva: number; envio: number; otros: number; falladas: number; ultimoPrecio: number; primerPrecio: number; ultimaFecha: string; primeraFecha: string }>();
  for (const d of desglose) {
    const mes = d.p.fecha.slice(0, 7);
    const m = porMes.get(mes) ?? { mes, neto: 0, envio: 0, iva: 0, otros: 0, total: 0, pedidos: 0 };
    porMes.set(mes, { mes, neto: r2(m.neto + d.neto), envio: r2(m.envio + d.envio), iva: r2(m.iva + d.iva), otros: r2(m.otros + d.otros), total: r2(m.total + d.p.total), pedidos: m.pedidos + 1 });

    const v = porProveedor.get(d.p.proveedorId) ?? { id: d.p.proveedorId, proveedor: d.p.proveedor, total: 0, envio: 0, pendiente: 0, pedidos: 0, unidades: 0, falladas: 0, perdido: 0 };
    porProveedor.set(v.id, { ...v, total: r2(v.total + d.p.total), envio: r2(v.envio + d.envio), pendiente: r2(v.pendiente + d.saldo), pedidos: v.pedidos + 1, unidades: r2(v.unidades + d.unidades),
      falladas: r2(v.falladas + suma(d.p.reclamos, (x) => x.unidades)), perdido: r2(v.perdido + suma(d.p.reclamos, perdidaDe)) });

    // El envío va en partes iguales por unidad (igual que en Stock); IVA según su renglón; otros cargos según el precio.
    const bruto = suma(d.p.items, (i) => i.bruto);
    for (const i of d.p.items) {
      const clave = i.producto.trim().toLowerCase();
      const x = porProducto.get(clave) ?? { producto: i.producto, unidades: 0, neto: 0, iva: 0, envio: 0, otros: 0, falladas: 0, ultimoPrecio: 0, primerPrecio: 0, ultimaFecha: "", primeraFecha: "9999" };
      const unit = i.cantidad > 0 ? r2(i.neto / i.cantidad) : 0;
      porProducto.set(clave, { ...x, unidades: r2(x.unidades + i.cantidad), neto: r2(x.neto + i.neto), iva: r2(x.iva + i.bruto - i.neto),
        envio: r2(x.envio + (d.unidades > 0 ? (d.envio * i.cantidad) / d.unidades : 0)), otros: r2(x.otros + (bruto > 0 ? (d.otros * i.bruto) / bruto : 0)),
        ...(d.p.fecha >= x.ultimaFecha ? { ultimaFecha: d.p.fecha, ultimoPrecio: unit } : {}), ...(d.p.fecha < x.primeraFecha ? { primeraFecha: d.p.fecha, primerPrecio: unit } : {}) });
    }
    for (const c of d.p.reclamos) {
      const x = porProducto.get(c.producto.trim().toLowerCase());
      if (x) x.falladas = r2(x.falladas + c.unidades);
    }
  }

  return {
    pedidos: desglose.sort((a, b) => b.p.fecha.localeCompare(a.p.fecha) || b.p.numero - a.p.numero),
    total, neto, envio, iva: suma(desglose, (d) => d.iva), ivaNoRec: suma(pedidos, (p) => suma(p.items, (i) => i.ivaNoRec ?? 0)), otros: suma(desglose, (d) => d.otros),
    pagado: suma(pedidos, (p) => Math.min(p.pagado, p.total)), pendiente: suma(desglose, (d) => d.saldo),
    unidades: suma(desglose, (d) => d.unidades), ticket: pedidos.length ? r2(total / pedidos.length) : 0,
    envioSobreMercaderia: neto > 0 ? envio / neto : 0,
    reclamos: { casos: reclamos.length, falladas, controladas, tasa: controladas > 0 ? falladas / controladas : 0, abierto: de("abierto"), repuesto: de("repuesto"), reintegrado: de("reintegrado"), perdida: suma(reclamos, perdidaDe) },
    meses: [...porMes.values()].sort((a, b) => a.mes.localeCompare(b.mes)),
    proveedores: [...porProveedor.values()].sort((a, b) => b.total - a.total),
    productos: [...porProducto.values()].map((x) => ({ ...x, costoReal: x.unidades > 0 ? r2((x.neto + x.envio + x.otros) / x.unidades) : 0, variacion: x.primerPrecio > 0 && x.primeraFecha !== x.ultimaFecha ? x.ultimoPrecio / x.primerPrecio - 1 : null }))
      .sort((a, b) => b.neto - a.neto),
  };
}
export type Resumen = ReturnType<typeof resumir>;

/** Renglones de un pedido: el envío va parejo por unidad y los otros cargos según el precio; el último absorbe el redondeo. */
export function detalle(d: Resumen["pedidos"][number]) {
  const bruto = suma(d.p.items, (i) => i.bruto);
  let envio = d.envio, total = d.p.total;
  return d.p.items.map((i, k) => {
    const ultimo = k === d.p.items.length - 1;
    const e = ultimo ? r2(envio) : r2(d.unidades > 0 ? (d.envio * i.cantidad) / d.unidades : 0);
    const t = ultimo ? r2(total) : r2(i.bruto + e + (bruto > 0 ? (d.otros * i.bruto) / bruto : 0));
    envio -= e; total -= t;
    return { producto: i.producto, cantidad: i.cantidad, unitario: i.cantidad > 0 ? r2(i.neto / i.cantidad) : 0, neto: i.neto, iva: r2(i.bruto - i.neto),
      alicuota: i.neto > 0 ? Math.round((i.bruto / i.neto - 1) * 1000) / 10 : 0, envio: e, total: t };
  });
}

export const PERIODOS = [["mes", "Este mes"], ["3m", "3 meses"], ["12m", "12 meses"], ["todo", "Todo"]] as const;
/** Primer día que entra en el período ("" = sin límite). */
export function desdeDe(periodo: string, hoy: string): string {
  const atras = periodo === "mes" ? 0 : periodo === "3m" ? 2 : periodo === "12m" ? 11 : null;
  if (atras === null) return "";
  const [a, m] = hoy.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1 - atras, 1)).toISOString().slice(0, 10);
}
export const nombreMes = (mes: string) => new Date(mes + "-15T12:00:00Z").toLocaleDateString("es-AR", { month: "short", year: "2-digit", timeZone: "UTC" });
export const ESTADOS = { confirmado: "En proceso", en_camino: "En camino", recibido: "Recibido" } as const;
export const porciento = (n: number) => `${(n * 100).toLocaleString("es-AR", { maximumFractionDigits: 1 })}%`;
