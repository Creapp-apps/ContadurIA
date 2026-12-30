"use client";
import { useSyncExternalStore } from "react";
import type { TipoChip } from "./orden-pago";

/** Qué comprobantes mostrar. Vive fuera de las pantallas: al pagar, la tarjeta puede desaparecer y el visor sigue abierto. */
export type Abrir = { pedidoId?: string | null; pagoId?: string | null; devolucionId?: string; tipo: TipoChip };
let actual: Abrir | null = null;
const oyentes = new Set<() => void>();
const emitir = () => oyentes.forEach((f) => f());
export const abrirComprobantes = (a: Abrir) => { actual = a; emitir(); };
export const cerrarComprobantes = () => { actual = null; emitir(); };
export const useVisor = () => useSyncExternalStore((f) => { oyentes.add(f); return () => void oyentes.delete(f); }, () => actual, () => null);
