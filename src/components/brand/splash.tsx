"use client";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { ACCENT, ARCO, BASE, ESCALA, GLIFOS, INK, TILDE } from "./glifos";

// Se muestra una vez por sesión del navegador. Click o Esc la saltean.
const CLAVE = "contaduria-splash";
const oyentes = new Set<() => void>();
const visto = () => { try { return sessionStorage.getItem(CLAVE) === "1"; } catch { return true; } };
const suscribir = (f: () => void) => { oyentes.add(f); return () => void oyentes.delete(f); };
const cerrar = () => { try { sessionStorage.setItem(CLAVE, "1"); } catch {} oyentes.forEach((f) => f()); };

const ESLOGAN = ["Es", "hora", "de", "ordenar", "tus", "números"];
const MEZCLADOS = [4, 1, 5, 2, 3];
const ORDENADOS = [1, 2, 3, 4, 5];
const EASE = [0.16, 1, 0.3, 1] as const;

export function Splash() {
  const yaVisto = useSyncExternalStore(suscribir, visto, () => false);
  const reducido = !!useReducedMotion();
  const [orden, setOrden] = useState(MEZCLADOS);
  const t = (s: number) => (reducido ? 0 : s);

  useEffect(() => {
    if (yaVisto) return;
    const timers = [setTimeout(() => setOrden(ORDENADOS), t(3300)), setTimeout(cerrar, reducido ? 1400 : 5200)];
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && cerrar();
    window.addEventListener("keydown", onKey);
    return () => { timers.forEach(clearTimeout); window.removeEventListener("keydown", onKey); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [yaVisto, reducido]);

  const ordenado = orden === ORDENADOS;

  return (
    <AnimatePresence>
      {!yaVisto && (
        <motion.div key="splash" role="dialog" aria-label="Bienvenida a ContadurIA" onClick={cerrar}
          exit={{ opacity: 0, scale: 1.03 }} transition={{ duration: 0.55, ease: "easeInOut" }}
          className="fixed inset-0 z-[100] grid cursor-pointer place-items-center overflow-hidden bg-[#fafaf9]">
          <motion.div aria-hidden initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 2.4, ease: "easeOut" }}
            className="absolute size-[760px] rounded-full" style={{ background: "radial-gradient(closest-side, rgba(194,65,12,.13), rgba(251,146,60,.06) 55%, transparent)" }} />

          <div className="relative flex flex-col items-center">
            <div className="flex items-center gap-1">
              {/* Símbolo: el arco entra girando y se dibuja; el tilde cae después y se dibuja. */}
              <svg viewBox="0 0 136 136" width={128} height={128} role="img" aria-label="ContadurIA">
                <motion.g style={{ transformOrigin: "68px 68px" }} initial={reducido ? false : { rotate: -200, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }}
                  transition={{ duration: 1.25, delay: 0.1, ease: EASE }}>
                  <motion.path d={ARCO} fill="none" stroke={INK} strokeWidth={22} strokeLinecap="round" initial={reducido ? false : { pathLength: 0 }} animate={{ pathLength: 1 }}
                    transition={{ duration: 1.1, delay: 0.1, ease: [0.6, 0, 0.2, 1] }} />
                </motion.g>
                <motion.g style={{ transformOrigin: "84px 70px" }} initial={reducido ? false : { rotate: 140, scale: 0.55, opacity: 0 }} animate={{ rotate: 0, scale: 1, opacity: 1 }}
                  transition={{ duration: 0.9, delay: 0.75, ease: EASE }}>
                  <motion.path d={TILDE} fill="none" stroke={ACCENT} strokeWidth={16} strokeLinecap="round" strokeLinejoin="round" initial={reducido ? false : { pathLength: 0 }} animate={{ pathLength: 1 }}
                    transition={{ duration: 0.55, delay: 0.85, ease: [0.6, 0, 0.2, 1] }} />
                </motion.g>
              </svg>
              {/* Nombre: se abre al costado del símbolo, letra por letra; "IA" cierra en naranja. */}
              <motion.div initial={reducido ? false : { width: 0 }} animate={{ width: "auto" }} transition={{ duration: 1, delay: t(1.5), ease: EASE }} className="overflow-hidden">
                <svg viewBox="160 0 539 136" height={128} width={(128 * 539) / 136} role="img" aria-label="ContadurIA" className="block max-w-none">
                  {GLIFOS.map((g, i) => (
                    <motion.g key={i} initial={reducido ? false : { opacity: 0, y: 26 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: t(1.6 + i * 0.055), ease: EASE }}>
                      <path fill={g.ia ? ACCENT : INK} transform={`translate(${g.x} ${BASE}) scale(${ESCALA} ${-ESCALA})`} d={g.d} />
                    </motion.g>
                  ))}
                </svg>
              </motion.div>
            </div>

            <p className="mt-7 flex flex-wrap justify-center gap-x-2 text-xl text-ink-60">
              {ESLOGAN.map((p, i) => (
                <motion.span key={i} initial={reducido ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: t(2.4 + i * 0.09) }}
                  className={p === "números" ? "font-semibold text-[#c2410c]" : undefined}>{p}</motion.span>
              ))}
            </p>

            <motion.div initial={reducido ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: t(2.8), duration: 0.5 }} className="mt-5 flex gap-2" aria-hidden>
              {orden.map((n) => (
                <motion.span key={n} layout animate={{ backgroundColor: ordenado ? "#ffedd5" : "#f5f5f4", color: ordenado ? "#9a3412" : "#1c1917" }}
                  transition={{ layout: { type: "spring", stiffness: 260, damping: 24 }, backgroundColor: { delay: 0.3 }, color: { delay: 0.3 } }}
                  className="grid size-10 place-items-center rounded-lg text-sm font-semibold tabular-nums">{n}</motion.span>
              ))}
            </motion.div>
          </div>
          <span className="absolute bottom-6 text-xs text-ink-40">Tocá para continuar</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
