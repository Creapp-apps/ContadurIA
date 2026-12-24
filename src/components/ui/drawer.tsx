"use client";
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import { useEffect } from "react";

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
        <>
          <motion.div key="fondo" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} className="fixed inset-0 z-30 bg-ink/20" />
          <motion.aside key="panel" role="dialog" aria-modal="true" aria-label={title}
            initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={{ type: "spring", stiffness: 380, damping: 40 }}
            style={{ maxWidth: width }} className="fixed inset-y-0 right-0 z-40 flex w-full flex-col bg-white shadow-2xl">
            <div className="flex items-center gap-3 px-6 py-5">
              <h2 className="text-lg font-semibold">{title}</h2>
              {subtitle && <span className="text-ink-40">{subtitle}</span>}
              <button onClick={onClose} aria-label="Cerrar" className="ml-auto grid size-8 place-items-center rounded-lg hover:bg-wash"><X className="size-4" /></button>
            </div>
            {children}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
