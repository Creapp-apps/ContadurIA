"use client";
import { motion } from "motion/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

export type Pos = { left: number; top: number; width: number; arriba: boolean };

/**
 * Posiciona un panel flotante junto a su disparador. Se renderiza en un portal para que ningún modal
 * ni contenedor con scroll lo recorte, y se reubica si se hace scroll o cambia el tamaño de la ventana.
 */
export function usePopover(alto: number) {
  const ancla = useRef<HTMLElement | null>(null);
  const [pos, setPos] = useState<Pos | null>(null);
  const abierto = pos !== null;

  const medir = useCallback(() => {
    const el = ancla.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const abajo = window.innerHeight - r.bottom, arriba = r.top;
    const sobre = abajo < Math.min(alto, 260) && arriba > abajo;
    setPos({ left: Math.max(8, Math.min(r.left, window.innerWidth - Math.max(r.width, 8) - 8)), top: sobre ? r.top : r.bottom, width: r.width, arriba: sobre });
  }, [alto]);

  const cerrar = useCallback(() => setPos(null), []);

  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: PointerEvent) => {
      const t = e.target as Node;
      if (ancla.current?.contains(t) || (t as HTMLElement).closest?.("[data-popover]")) return;
      setPos(null);
    };
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); setPos(null); ancla.current?.focus(); } };
    window.addEventListener("pointerdown", fuera, true);
    window.addEventListener("keydown", tecla, true);
    window.addEventListener("resize", medir);
    window.addEventListener("scroll", medir, true);
    return () => {
      window.removeEventListener("pointerdown", fuera, true);
      window.removeEventListener("keydown", tecla, true);
      window.removeEventListener("resize", medir);
      window.removeEventListener("scroll", medir, true);
    };
  }, [abierto, medir]);

  return { anclaRef: ancla, pos, abierto, abrir: medir, cerrar };
}

/** Panel animado: nace del borde del disparador con un resorte corto. Usar dentro de <AnimatePresence>. */
export function Panel({ pos, className, children, minWidth, ...rest }: { pos: Pos; className?: string; children: React.ReactNode; minWidth?: number } & React.HTMLAttributes<HTMLDivElement>) {
  const estilo: React.CSSProperties = { position: "fixed", left: pos.left, minWidth: Math.max(pos.width, minWidth ?? 0), transformOrigin: pos.arriba ? "bottom" : "top", zIndex: 300 };
  if (pos.arriba) estilo.bottom = window.innerHeight - pos.top + 6; else estilo.top = pos.top + 6;
  return createPortal(
    <motion.div data-popover {...(rest as object)} style={estilo}
      initial={{ opacity: 0, scale: 0.93, y: pos.arriba ? 10 : -10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96, y: pos.arriba ? 6 : -6, transition: { duration: 0.14 } }}
      transition={{ type: "spring", stiffness: 520, damping: 32, mass: 0.7 }}
      className={cn("overflow-hidden rounded-xl border border-black/[.07] bg-white p-1.5 shadow-[0_18px_50px_-12px_rgba(28,25,23,.28),0_2px_8px_rgba(28,25,23,.06)]", className)}>
      {children}
    </motion.div>,
    document.body,
  );
}
