"use client";
import { AnimatePresence, motion } from "motion/react";
import { Info, TriangleAlert } from "lucide-react";
import { useEffect } from "react";
import { cerrarConfirmacion, usePedidoConfirmacion } from "@/lib/confirmar";
import { cn } from "@/lib/utils";

/** Diálogo de confirmación propio (se monta una sola vez en el layout raíz). */
export function ConfirmarHost() {
  const p = usePedidoConfirmacion();

  useEffect(() => {
    if (!p) return;
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); if (!p.opts.bloqueante) cerrarConfirmacion(false); } };
    window.addEventListener("keydown", tecla, true);
    return () => window.removeEventListener("keydown", tecla, true);
  }, [p]);

  const o = p?.opts;
  const peligro = !!o?.peligro;
  return (
    <AnimatePresence>
      {p && o && (
        <div key="confirmar" className="fixed inset-0 z-[260] grid place-items-center p-4">
          <motion.div aria-hidden initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} onClick={() => { if (!o.bloqueante) cerrarConfirmacion(false); }} className="absolute inset-0 bg-ink/30 backdrop-blur-[6px]" />
          <motion.div role="alertdialog" aria-modal="true" aria-labelledby="conf-t" aria-describedby={o.mensaje ? "conf-m" : undefined}
            initial={{ opacity: 0, y: 40, scale: 0.9, filter: "blur(8px)" }} animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: 16, scale: 0.96, filter: "blur(4px)", transition: { duration: 0.16 } }}
            transition={{ type: "spring", stiffness: 420, damping: 26, filter: { duration: 0.25 } }}
            className="relative w-full max-w-[420px] overflow-hidden rounded-3xl border border-black/[.06] bg-white p-6 shadow-[0_32px_96px_rgba(28,25,23,.3),0_4px_12px_rgba(28,25,23,.08)]">
            <motion.span aria-hidden className={cn("absolute inset-x-0 top-0 h-[3px] origin-left bg-gradient-to-r", peligro ? "from-[#c0392b] via-[#e2574c] to-[#f2a49d]" : "from-[#c2410c] via-[#fb923c] to-[#fdba74]")}
              initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1], delay: 0.08 }} />
            <motion.div initial={{ scale: 0, rotate: -25 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 500, damping: 14, delay: 0.1 }}
              className={cn("mb-4 grid size-12 place-items-center rounded-2xl", peligro ? "bg-snow-red text-[#c0392b]" : "bg-[#c2410c]/10 text-[#c2410c]")}>
              <motion.span animate={peligro ? { rotate: [0, -10, 10, -6, 6, 0] } : undefined} transition={{ delay: 0.45, duration: 0.6 }}>
                {peligro ? <TriangleAlert className="size-6" strokeWidth={1.9} /> : <Info className="size-6" strokeWidth={1.9} />}
              </motion.span>
            </motion.div>
            <h2 id="conf-t" className="text-lg font-semibold leading-6">{o.titulo}</h2>
            {o.mensaje && <p id="conf-m" className="mt-1.5 whitespace-pre-line text-ink-60">{o.mensaje}</p>}
            <div className="mt-6 flex items-center justify-end gap-2">
              {!o.soloAviso && (
                <button type="button" autoFocus={peligro} onClick={() => cerrarConfirmacion(false)}
                  className="h-10 rounded-lg px-4 text-ink-60 outline-none transition-[color,background-color,transform] duration-200 hover:bg-wash hover:text-ink focus-visible:ring-2 focus-visible:ring-ink/30 active:scale-[.97]">{o.cancelar ?? "Cancelar"}</button>
              )}
              <button type="button" autoFocus={!peligro || o.soloAviso} onClick={() => cerrarConfirmacion(true)}
                className={cn("h-10 rounded-lg px-4 font-medium text-white outline-none transition-[transform,box-shadow] duration-200 hover:-translate-y-px focus-visible:ring-2 focus-visible:ring-offset-2 active:translate-y-0 active:scale-[.97]",
                  peligro ? "bg-[#c0392b] hover:shadow-[0_8px_18px_rgba(192,57,43,.35)] focus-visible:ring-[#c0392b]/50" : "bg-ink hover:shadow-[0_8px_18px_rgba(28,25,23,.25)] focus-visible:ring-ink/40")}>{o.confirmar ?? "Aceptar"}</button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
