"use client";
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import { useEffect } from "react";

// Modal central: la tarjeta entra con resorte desde abajo, el fondo se desenfoca
// y el contenido se "arma" campo por campo (ver .armar en globals.css).
// Se sigue exportando como Drawer para no tocar las pantallas que ya lo usan.
export function Drawer({ open, onClose, title, subtitle, width = 560, children }:
  { open: boolean; onClose: () => void; title: string; subtitle?: string; width?: number; children: React.ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div key="modal" className="fixed inset-0 z-40 grid place-items-center p-4">
          <motion.div aria-hidden initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}
            onClick={onClose} className="absolute inset-0 bg-ink/25 backdrop-blur-[6px]" />
          <motion.div role="dialog" aria-modal="true" aria-label={title}
            initial={{ opacity: 0, y: 48, scale: 0.92, filter: "blur(8px)" }} animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: 24, scale: 0.96, filter: "blur(4px)", transition: { duration: 0.18 } }}
            transition={{ type: "spring", stiffness: 340, damping: 30, filter: { duration: 0.3 } }}
            style={{ maxWidth: width + 160 }}
            className="relative flex max-h-[min(88vh,920px)] w-full flex-col overflow-hidden rounded-3xl border border-black/[.06] bg-white shadow-[0_32px_96px_rgba(28,25,23,.28),0_4px_12px_rgba(28,25,23,.08)]">
            {/* Franja de acento que se dibuja al abrir. */}
            <motion.span aria-hidden className="absolute inset-x-0 top-0 h-[3px] origin-left bg-gradient-to-r from-[#c2410c] via-[#fb923c] to-[#fdba74]"
              initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1], delay: 0.1 }} />
            <div className="flex items-center gap-3 px-6 pb-3 pt-6">
              <h2 className="text-lg font-semibold">{title}</h2>
              {subtitle && <span className="text-ink-40 tabular-nums">{subtitle}</span>}
              <motion.button whileHover={{ rotate: 90 }} whileTap={{ scale: 0.88 }} onClick={onClose} aria-label="Cerrar"
                className="ml-auto grid size-8 place-items-center rounded-lg hover:bg-wash"><X className="size-4" /></motion.button>
            </div>
            <div className="armar flex min-h-0 flex-1 flex-col">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
