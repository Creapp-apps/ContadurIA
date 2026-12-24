"use client";
import { useSyncExternalStore } from "react";

// Estado de la pantalla de bienvenida que sigue al login. Vive fuera de React para sobrevivir al cambio de página.
export type Rect = { top: number; left: number; width: number; height: number };
export type Variante = "bienvenida" | "despedida";
type Estado = { variante: Variante; fase: "off" | "entra" | "saliendo"; rect: Rect | null; nombre: string | null; empresa: string | null; listo: boolean; espera: boolean; t0: number };

const APAGADO: Estado = { variante: "bienvenida", fase: "off", rect: null, nombre: null, empresa: null, listo: false, espera: false, t0: 0 };
let estado = APAGADO;
const oyentes = new Set<() => void>();
const poner = (p: Partial<Estado>) => { estado = { ...estado, ...p }; oyentes.forEach((f) => f()); };

export const bienvenida = {
  leer: () => estado,
  iniciar(d: { rect: Rect; nombre?: string | null; empresa?: string | null; variante?: Variante }) {
    const variante = d.variante ?? "bienvenida";
    if (variante === "bienvenida") { try { sessionStorage.setItem("contaduria-splash", "1"); } catch {} } // la splash de sesión no debe repetirse debajo
    poner({ variante, fase: "entra", rect: d.rect, nombre: d.nombre ?? null, empresa: d.empresa ?? null, listo: false, espera: true, t0: performance.now() });
  },
  /** La pantalla de destino ya montó. */
  listo() { if (estado.fase === "entra" && !estado.listo) poner({ listo: true }); },
  salir() { if (estado.fase === "entra") poner({ fase: "saliendo", espera: false }); },
  fin() { poner({ ...APAGADO }); },
};

const suscribir = (f: () => void) => { oyentes.add(f); return () => void oyentes.delete(f); };
export const useBienvenida = () => useSyncExternalStore(suscribir, bienvenida.leer, () => APAGADO);
