"use client";
import { useSyncExternalStore } from "react";

// Preferencias de navegación guardadas en el navegador, sin estado de React.
function crearStore<T extends string>(clave: string, porDefecto: T, validos: readonly T[]) {
  const oyentes = new Set<() => void>();
  // Valor que pide la pantalla actual: no se guarda, y elegir a mano lo anula.
  let forzado: T | null = null;
  const leer = (): T => { if (forzado) return forzado; try { const v = localStorage.getItem(clave) as T | null; return v && validos.includes(v) ? v : porDefecto; } catch { return porDefecto; } };
  const forzar = (v: T | null) => { forzado = v; oyentes.forEach((f) => f()); };
  const set = (v: T) => { forzado = null; try { localStorage.setItem(clave, v); } catch {} oyentes.forEach((f) => f()); };
  const suscribir = (f: () => void) => { oyentes.add(f); return () => void oyentes.delete(f); };
  function useValor() { return useSyncExternalStore(suscribir, leer, () => porDefecto); }
  return { leer, set, forzar, useValor };
}

export type Modo = "lateral" | "inferior";
export type Ancho = "expandido" | "colapsado";
export const modoStore = crearStore<Modo>("nav-modo", "lateral", ["lateral", "inferior"]);
export const anchoStore = crearStore<Ancho>("nav-ancho", "expandido", ["expandido", "colapsado"]);

// Ritmo de la transición entre secciones. Se guarda por navegador, no por empresa.
export type Animacion = "completa" | "agil" | "sin";
export const animStore = crearStore<Animacion>("nav-animacion", "completa", ["completa", "agil", "sin"]);
export const RITMOS: Record<Animacion, { carga: number; despliegue: number; revela: number } | null> = {
  completa: { carga: 1300, despliegue: 1050, revela: 600 },
  agil: { carga: 450, despliegue: 650, revela: 350 },
  sin: null,
};
