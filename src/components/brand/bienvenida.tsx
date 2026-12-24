"use client";
import { motion } from "motion/react";
import { useEffect, useEffectEvent } from "react";
import { bienvenida, useBienvenida } from "@/lib/bienvenida";
import { ARCO, TILDE } from "./glifos";

const MIN = 3400;   // tiempo mínimo en pantalla: que la bienvenida se lea y se sienta
const MAX = 9000;   // salida de seguridad si la pantalla de destino no avisa
const EASE = [0.16, 1, 0.3, 1] as const;
const MASCARA = "radial-gradient(circle farthest-corner at 50% 50%, transparent var(--r), #000 calc(var(--r) + 4%))";

/** Avisa que la pantalla actual ya montó, para que la bienvenida pueda retirarse. */
export function ListoSignal() {
  useEffect(() => { bienvenida.listo(); }, []);
  return null;
}

export function Bienvenida() {
  const e = useBienvenida();
  const salir = useEffectEvent(() => bienvenida.salir());

  useEffect(() => {
    if (e.fase !== "entra") return;
    const t = [setTimeout(salir, Math.max(0, MAX - (performance.now() - e.t0)))];
    if (e.listo) t.push(setTimeout(salir, Math.max(0, MIN - (performance.now() - e.t0))));
    return () => t.forEach(clearTimeout);
  }, [e.fase, e.listo, e.t0]);

  useEffect(() => {
    if (e.fase !== "saliendo") return;
    const t = setTimeout(() => bienvenida.fin(), 1300);
    return () => clearTimeout(t);
  }, [e.fase]);

  if (e.fase === "off" || !e.rect) return null;
  const sale = e.fase === "saliendo";
  const r = e.rect, W = window.innerWidth, H = window.innerHeight;
  const letras = Array.from("Bienvenido");

  return (
    <motion.div
      aria-live="polite" role="status" className="fixed inset-0 z-[200]"
      style={{ WebkitMaskImage: MASCARA, maskImage: MASCARA } as React.CSSProperties}
      initial={{ "--r": "-6%" } as never}
      animate={{ "--r": sale ? "100%" : "-6%" } as never}
      transition={{ duration: 1.1, ease: [0.65, 0, 0.2, 1] }}
    >
      {/* La tarjeta del login, ya cubierta de naranja, se expande hasta llenar toda la pantalla. */}
      <motion.div
        className="absolute overflow-hidden bg-gradient-to-b from-[#fb923c] to-[#c2410c]"
        initial={{ top: r.top, left: r.left, width: r.width, height: r.height, borderRadius: 22 }}
        animate={{ top: 0, left: 0, width: W, height: H, borderRadius: 0 }}
        transition={{ duration: 0.95, ease: EASE }}
      />

      <motion.div className="absolute inset-0 grid place-items-center overflow-hidden text-white" initial={{ opacity: 0 }} animate={{ opacity: sale ? 0 : 1 }} transition={{ duration: sale ? 0.35 : 0.5, delay: sale ? 0 : 0.55 }}>
        {[0.2, 0.55, 0.9].map((d, i) => (
          <motion.span key={i} aria-hidden className="absolute size-[260px] rounded-full border-2 border-white/40" initial={{ scale: 0.2, opacity: 0 }} animate={{ scale: [0.2, 4.2], opacity: [0.7, 0] }} transition={{ duration: 2.2, delay: 0.7 + d, ease: "easeOut" }} />
        ))}
        {[["-left-10 bottom-[-60px] size-[220px]", 0], ["right-[12%] -bottom-10 size-[120px]", 0.6], ["left-[16%] top-[14%] size-[70px]", 1.1]].map(([c, d], i) => (
          <motion.div key={i} aria-hidden className={`liq-esfera absolute rounded-full ${c}`} initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: [0, -16, 0] }} transition={{ opacity: { duration: 0.8, delay: 0.9 + (d as number) }, y: { duration: 5 + i, repeat: Infinity, ease: "easeInOut", delay: d as number } }} />
        ))}

        <div className="relative z-10 flex flex-col items-center px-6 text-center">
          <svg viewBox="0 0 136 136" className="mb-7 size-[88px]" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <motion.path d={ARCO} stroke="currentColor" strokeWidth="22" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.9, delay: 0.7, ease: EASE }} />
            <motion.path d={TILDE} stroke="currentColor" strokeWidth="16" opacity=".8" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.6, delay: 1.35, ease: EASE }} />
          </svg>

          <h1 className="flex text-[clamp(46px,9.5vw,124px)] font-extrabold leading-none tracking-[-0.045em]" aria-label="Bienvenido">
            {letras.map((c, i) => (
              <motion.span key={i} aria-hidden className="inline-block" initial={{ y: 70, opacity: 0, filter: "blur(14px)" }} animate={{ y: 0, opacity: 1, filter: "blur(0px)" }} transition={{ type: "spring", stiffness: 160, damping: 18, delay: 1.0 + i * 0.05 }}>{c}</motion.span>
            ))}
          </h1>

          {(e.nombre || e.empresa) && (
            <motion.p className="mt-5 text-[clamp(16px,2vw,24px)] font-semibold" initial={{ y: 18, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ duration: 0.7, delay: 1.75, ease: EASE }}>
              {[e.nombre, e.empresa].filter(Boolean).join(" · ")}
            </motion.p>
          )}
          <motion.p className="mt-3 text-[clamp(14px,1.6vw,20px)] opacity-90" initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 0.9 }} transition={{ duration: 0.7, delay: 2.0, ease: EASE }}>
            Es hora de ordenar tus <span className="font-bold underline decoration-white/60 decoration-2 underline-offset-4">números</span>.
          </motion.p>

          <div className="mt-10 h-[3px] w-[220px] overflow-hidden rounded-full bg-white/25" aria-hidden>
            <motion.div className="h-full origin-left rounded-full bg-white" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: (MIN - 900) / 1000, delay: 0.9, ease: "easeInOut" }} />
          </div>
          <motion.span className="mt-3 text-xs tracking-wide opacity-70" initial={{ opacity: 0 }} animate={{ opacity: 0.7 }} transition={{ delay: 1.4 }}>Preparando tu panel…</motion.span>
        </div>
      </motion.div>
    </motion.div>
  );
}
