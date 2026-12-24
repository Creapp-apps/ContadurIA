"use client";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { LogoMark } from "./logo-mark";

// Se muestra una vez por sesión del navegador. Click o Esc la saltean.
const CLAVE = "contaduria-splash";
const oyentes = new Set<() => void>();
const visto = () => { try { return sessionStorage.getItem(CLAVE) === "1"; } catch { return true; } };
const suscribir = (f: () => void) => { oyentes.add(f); return () => void oyentes.delete(f); };
const cerrar = () => { try { sessionStorage.setItem(CLAVE, "1"); } catch {} oyentes.forEach((f) => f()); };

const NOMBRE = "Contaduría".split("");
const ESLOGAN = "Es hora de ordenar tus números".split(" ");
const MEZCLADOS = [4, 1, 5, 2, 3];
const ORDENADOS = [1, 2, 3, 4, 5];

export function Splash() {
  const yaVisto = useSyncExternalStore(suscribir, visto, () => false);
  const reducido = useReducedMotion();
  const [orden, setOrden] = useState(MEZCLADOS);

  useEffect(() => {
    if (yaVisto) return;
    const t = [
      setTimeout(() => setOrden(ORDENADOS), reducido ? 0 : 3300),
      setTimeout(cerrar, reducido ? 1400 : 5200),
    ];
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && cerrar();
    window.addEventListener("keydown", onKey);
    return () => { t.forEach(clearTimeout); window.removeEventListener("keydown", onKey); };
  }, [yaVisto, reducido]);

  return (
    <AnimatePresence>
      {!yaVisto && (
        <motion.div key="splash" role="dialog" aria-label="Bienvenida a Contaduría" onClick={cerrar}
          exit={{ opacity: 0, scale: 1.03 }} transition={{ duration: 0.55, ease: "easeInOut" }}
          className="fixed inset-0 z-[100] grid cursor-pointer place-items-center overflow-hidden bg-white">
          <motion.div aria-hidden initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 2.4, ease: "easeOut" }}
            className="absolute size-[720px] rounded-full" style={{ background: "radial-gradient(closest-side, rgba(149,164,252,.22), rgba(161,227,203,.10) 55%, transparent)" }} />
          <div className="relative flex flex-col items-center">
            <div className="flex items-center">
              <LogoMark size={112} animado />
              <motion.div initial={reducido ? false : { width: 0 }} animate={{ width: "auto" }} transition={{ duration: 0.9, delay: reducido ? 0 : 1.55, ease: [0.16, 1, 0.3, 1] }} className="overflow-hidden">
                <div className="flex whitespace-nowrap py-2 pl-5 pr-1 text-[64px] font-semibold leading-none tracking-tight text-ink" aria-label="Contaduría">
                  {NOMBRE.map((l, i) => (
                    <motion.span key={i} aria-hidden initial={reducido ? false : { y: "70%", opacity: 0 }} animate={{ y: 0, opacity: 1 }}
                      transition={{ duration: 0.6, delay: reducido ? 0 : 1.7 + i * 0.05, ease: [0.16, 1, 0.3, 1] }}>{l}</motion.span>
                  ))}
                </div>
              </motion.div>
            </div>
            <p className="mt-6 flex flex-wrap justify-center gap-x-2 text-lg text-ink-60">
              {ESLOGAN.map((p, i) => (
                <motion.span key={i} initial={reducido ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.5, delay: reducido ? 0 : 2.35 + i * 0.09 }}>{p}</motion.span>
              ))}
            </p>
            <motion.div initial={reducido ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: reducido ? 0 : 2.6, duration: 0.5 }} className="mt-5 flex gap-2" aria-hidden>
              {orden.map((n) => (
                <motion.span key={n} layout transition={{ type: "spring", stiffness: 260, damping: 24 }}
                  className="grid size-9 place-items-center rounded-lg bg-wash text-sm font-semibold tabular-nums text-ink">{n}</motion.span>
              ))}
            </motion.div>
          </div>
          <span className="absolute bottom-6 text-xs text-ink-40">Tocá para continuar</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
