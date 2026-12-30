"use client";
import { useEffect, useSyncExternalStore } from "react";
import type { Dolar } from "./dolar";
import { CASA, cotizacionDe, type Casa, type ReglaDolar } from "./regla-dolar";

// Un valor por tipo de dólar, compartido por toda la pantalla: se actualiza cada 5 minutos.
const valores = new Map<Casa, Dolar>();
const pedidos = new Map<Casa, number>();
const oyentes = new Set<() => void>();
const suscribir = (f: () => void) => { oyentes.add(f); return () => { oyentes.delete(f); }; };

async function refrescar(casa: Casa) {
  if (Date.now() - (pedidos.get(casa) ?? 0) < 60_000) return;
  pedidos.set(casa, Date.now());
  try {
    const r = await fetch(`/api/dolar?casa=${casa}`);
    const d = (await r.json()) as Dolar | null;
    if (d?.venta) { valores.set(casa, d); oyentes.forEach((f) => f()); }
  } catch {
    pedidos.delete(casa);
  }
}

export function useDolar(casa: Casa = "blue") {
  useEffect(() => {
    void refrescar(casa);
    const t = setInterval(() => void refrescar(casa), 300_000);
    return () => clearInterval(t);
  }, [casa]);
  return useSyncExternalStore(suscribir, () => valores.get(casa) ?? null, () => null);
}

/** Para listas con varios proveedores: devuelve la cotización de hoy según la regla de cada uno. */
export function useCotizacionDe() {
  const venta = { blue: useDolar(CASA.blue)?.venta, oficial: useDolar(CASA.oficial)?.venta, mep: useDolar(CASA.mep)?.venta };
  return (r: ReglaDolar) => cotizacionDe(r, (r.tipo === "acordado" ? null : venta[r.tipo]) ?? null);
}

export const formatUsd = (n: number) => "US$ " + n.toLocaleString("es-AR", { maximumFractionDigits: 2 });
