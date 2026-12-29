import { diasEntre } from "@/lib/fechas";

export type Plazo = { pedidos: number; total: number; preparacion: number; envio: number; minimo: number; maximo: number };
type Recorrido = { proveedor_id: string; fecha: string; fecha_despacho: string | null; fecha_recepcion: string | null };

/**
 * Cuánto tarda de verdad cada proveedor, del pedido a la llegada.
 * Solo cuentan las compras con despacho cargado: en las anteriores la llegada es la del día en que se marcó.
 */
export function plazosReales(pedidos: Recorrido[]) {
  const grupos = new Map<string, { total: number; preparacion: number }[]>();
  for (const p of pedidos) {
    // Fechas anteriores al pedido son un error de carga: no promedian.
    if (!p.fecha_despacho || !p.fecha_recepcion || p.fecha_despacho < p.fecha || p.fecha_recepcion < p.fecha) continue;
    grupos.set(p.proveedor_id, [...(grupos.get(p.proveedor_id) ?? []), { total: diasEntre(p.fecha, p.fecha_recepcion), preparacion: diasEntre(p.fecha, p.fecha_despacho) }]);
  }
  return new Map([...grupos].map(([id, v]): [string, Plazo] => {
    const media = (f: (x: (typeof v)[number]) => number) => Math.round((v.reduce((s, x) => s + f(x), 0) / v.length) * 10) / 10;
    const total = media((x) => x.total), preparacion = media((x) => x.preparacion);
    return [id, { pedidos: v.length, total, preparacion, envio: Math.round((total - preparacion) * 10) / 10, minimo: Math.min(...v.map((x) => x.total)), maximo: Math.max(...v.map((x) => x.total)) }];
  }));
}
