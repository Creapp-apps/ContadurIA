"use client";
import { motion } from "motion/react";
import { Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

const ESPERA = 3000;

/** Aviso que entra desde el costado. Solo elimina si se mantiene apretado el botón los 3 segundos. */
export function EliminarPedido({ titulo, detalle, pendiente, error, onCancel, onConfirm }: {
  titulo: string; detalle: string; pendiente: boolean; error: string | null; onCancel: () => void; onConfirm: () => void;
}) {
  const [apretando, setApretando] = useState(false);
  const reloj = useRef<ReturnType<typeof setTimeout> | null>(null);
  const soltar = () => { if (reloj.current) clearTimeout(reloj.current); reloj.current = null; setApretando(false); };
  const apretar = () => {
    if (reloj.current || pendiente) return;
    setApretando(true);
    reloj.current = setTimeout(() => { reloj.current = null; setApretando(false); onConfirm(); }, ESPERA);
  };
  useEffect(() => {
    const salir = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", salir);
    window.addEventListener("blur", soltar);
    return () => { window.removeEventListener("keydown", salir); window.removeEventListener("blur", soltar); soltar(); };
  }, [onCancel]);
  const tecla = (e: React.KeyboardEvent) => e.key === " " || e.key === "Enter";

  return createPortal(
    <motion.div role="alertdialog" aria-label={titulo} initial={{ x: "110%", opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: "110%", opacity: 0 }}
      transition={{ type: "spring", stiffness: 380, damping: 32 }}
      className="fixed bottom-5 right-5 z-50 w-[360px] max-w-[calc(100vw-2.5rem)] rounded-2xl border border-[#c0392b]/30 bg-white p-4 shadow-[0_24px_64px_rgba(28,25,23,.28)]">
      <div className="flex items-start gap-3">
        <span className="grid size-9 flex-none place-items-center rounded-xl bg-snow-red text-[#c0392b]"><Trash2 className="size-4" /></span>
        <div className="min-w-0 flex-1"><p className="font-semibold">{titulo}</p><p className="mt-0.5 text-sm text-ink-60">{detalle}</p></div>
        <button type="button" onClick={onCancel} aria-label="Cancelar" className="grid size-7 flex-none place-items-center rounded-lg hover:bg-wash"><X className="size-4" /></button>
      </div>
      <motion.button type="button" autoFocus disabled={pendiente} whileTap={{ scale: 0.97 }}
        onPointerDown={(e) => e.button === 0 && apretar()} onPointerUp={soltar} onPointerLeave={soltar} onPointerCancel={soltar}
        onKeyDown={(e) => { if (tecla(e)) { e.preventDefault(); if (!e.repeat) apretar(); } }} onKeyUp={(e) => tecla(e) && soltar()}
        onContextMenu={(e) => e.preventDefault()}
        className="relative mt-3 h-11 w-full select-none touch-none overflow-hidden rounded-xl border border-[#c0392b] text-sm font-semibold text-[#c0392b] disabled:opacity-60">
        <span className="absolute inset-0 grid place-items-center">{pendiente ? "Eliminando…" : apretando ? "Seguí apretando…" : "Mantené apretado 3 segundos"}</span>
        {/* La capa roja se destapa de izquierda a derecha con el texto en blanco: se lee en las dos mitades. */}
        <motion.span aria-hidden initial={false} animate={{ clipPath: apretando || pendiente ? "inset(0 0% 0 0)" : "inset(0 100% 0 0)" }}
          transition={{ duration: apretando ? ESPERA / 1000 : 0.25, ease: "linear" }} className="absolute inset-0 grid place-items-center bg-[#c0392b] text-white">
          {pendiente ? "Eliminando…" : "Seguí apretando…"}
        </motion.span>
      </motion.button>
      {error && <p role="alert" className="mt-2 text-xs text-[#c0392b]">{error}</p>}
    </motion.div>,
    document.body,
  );
}
