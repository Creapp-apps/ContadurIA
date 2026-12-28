"use client";
import { useEffect, useSyncExternalStore } from "react";
import type { Dolar } from "./dolar";

// Un solo valor compartido por toda la pantalla: se actualiza cada 5 minutos.
let valor: Dolar | null = null;
let pedido = 0;
const oyentes = new Set<() => void>();
const suscribir = (f: () => void) => { oyentes.add(f); return () => { oyentes.delete(f); }; };

async function refrescar() {
  if (Date.now() - pedido < 60_000) return;
  pedido = Date.now();
  try {
    const r = await fetch("/api/dolar");
    const d = (await r.json()) as Dolar | null;
    if (d?.venta) { valor = d; oyentes.forEach((f) => f()); }
  } catch {
    pedido = 0;
  }
}

export function useDolar() {
  useEffect(() => {
    void refrescar();
    const t = setInterval(() => void refrescar(), 300_000);
    return () => clearInterval(t);
  }, []);
  return useSyncExternalStore(suscribir, () => valor, () => null);
}

export const formatUsd = (n: number) => "US$ " + n.toLocaleString("es-AR", { maximumFractionDigits: 2 });
