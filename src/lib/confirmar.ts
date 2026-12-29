"use client";
import { useSyncExternalStore } from "react";

export type OpcionesConfirmar = {
  titulo: string;
  mensaje?: string;
  /** Texto del botón de acción. */
  confirmar?: string;
  cancelar?: string;
  /** Acción destructiva: botón rojo y el foco queda en "Cancelar". */
  peligro?: boolean;
  /** Solo informa (un único botón). */
  soloAviso?: boolean;
  /** Solo se cierra con el botón: ni clic afuera ni Escape. */
  bloqueante?: boolean;
};
type Pedido = { opts: OpcionesConfirmar; resolver: (ok: boolean) => void } | null;

// El estado vive en globalThis: así hay una sola cola aunque el módulo se evalúe dos veces (recarga en caliente, chunks).
type Tienda = { actual: Pedido; oyentes: Set<() => void> };
const g = globalThis as { __confirmarTienda?: Tienda };
const tienda: Tienda = (g.__confirmarTienda ??= { actual: null, oyentes: new Set() });
const emitir = () => tienda.oyentes.forEach((f) => f());
const suscribir = (f: () => void) => { tienda.oyentes.add(f); return () => void tienda.oyentes.delete(f); };
const leer = () => tienda.actual;

/** Reemplaza a window.confirm: `if (await confirmar({ titulo: "…" })) …` */
export function confirmar(opts: OpcionesConfirmar): Promise<boolean> {
  tienda.actual?.resolver(false);
  return new Promise<boolean>((resolver) => { tienda.actual = { opts, resolver }; emitir(); });
}
/** Reemplaza a window.alert. */
export const avisar = (titulo: string, mensaje?: string) => confirmar({ titulo, mensaje, soloAviso: true, confirmar: "Entendido" }).then(() => undefined);

export const cerrarConfirmacion = (ok: boolean) => { const p = tienda.actual; tienda.actual = null; emitir(); p?.resolver(ok); };
export const usePedidoConfirmacion = () => useSyncExternalStore(suscribir, leer, () => null);
