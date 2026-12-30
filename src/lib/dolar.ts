import { cacheLife } from "next/cache";

import type { Casa } from "./regla-dolar";

export type Dolar = { venta: number; anterior: number | null; actualizado: string };

const json = async (url: string) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
};

/** Cotización vendedora (la que paga quien compra dólares) del tipo pedido y el cierre del día anterior. null si no hay dato. */
export async function dolarDe(casa: Casa = "blue"): Promise<Dolar | null> {
  "use cache";
  cacheLife("minutes");
  try {
    const hoy = await json(`https://dolarapi.com/v1/dolares/${casa}`) as { venta: number; fechaActualizacion: string };
    if (!(hoy.venta > 0)) return null;
    // La variación es un extra: si el historial no responde, se muestra igual la cotización.
    let anterior: number | null = null;
    try {
      const serie = await json(`https://api.argentinadatos.com/v1/cotizaciones/dolares/${casa}`) as { venta: number; fecha: string }[];
      anterior = serie.findLast((d) => d.fecha < hoy.fechaActualizacion.slice(0, 10))?.venta ?? null;
    } catch {}
    return { venta: hoy.venta, anterior, actualizado: hoy.fechaActualizacion };
  } catch {
    return null;
  }
}
