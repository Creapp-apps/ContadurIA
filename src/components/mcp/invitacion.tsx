"use client";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Plug, RotateCcw } from "lucide-react";
import { useEffect, useState } from "react";
import { Logo } from "@/components/brand/logo";
import { MarcaAgente } from "@/components/mcp/conector";

// Invitación a conectar un agente. Dos masas naranjas opuestas en diagonal, con borde de vidrio y grano, cubren la
// tarjeta y se separan hacia las esquinas; detrás aparece el titular, que se arma palabra por palabra. Después el
// titular se retira y cierra el sello: agentes × ContadurIA, la ruta dentro de la app y la frase de marca.
type Fase = "abre" | "marca";
const T_MARCA = 5400;

// Una masa con borde curvo y una punta larga; la otra es la misma girada 180° (simetría puntual, como en el original).
const FORMA = "M-1600 -1600 H1010 C1010 190 840 250 720 390 C650 470 560 530 430 548 C210 578 -400 560 -1600 560 Z";
const L1 = ["Conectá", "tu", "agente", "a", "ContadurIA"];
const L2 = ["y", "consultá", "tus", "números", "hoy."];
const MARCA = new Set(["ContadurIA"]);

function Masa({ lado, fase }: { lado: 1 | -1; fase: Fase }) {
  const cierre = { x: lado * 980, y: lado * 520, opacity: 0 };
  return (
    <motion.g initial={{ x: lado * -330, y: lado * -190 }} animate={fase === "abre" ? { x: lado * 560, y: lado * 320 } : cierre}
      transition={fase === "abre" ? { duration: 1.7, ease: [0.76, 0, 0.24, 1], delay: 0.15 } : { duration: 0.9, ease: [0.64, 0, 0.78, 0] }}>
      <g transform={lado === 1 ? "rotate(180 800 350)" : undefined}>
        <path d={FORMA} fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="26" strokeLinejoin="round" filter="url(#difumina)" />
        <path d={FORMA} fill="url(#naranja)" />
        <path d={FORMA} fill="#fff" filter="url(#grano)" opacity=".55" />
      </g>
    </motion.g>
  );
}

function Palabras({ palabras, base }: { palabras: string[]; base: number }) {
  return (
    <>
      {palabras.map((w, i) => (
        <motion.span key={w + i} className={MARCA.has(w) ? "text-[#c2410c]" : undefined} style={{ display: "inline-block", marginRight: "0.28em" }}
          initial={{ opacity: 0, y: 18, filter: "blur(10px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{ duration: 0.7, delay: base + i * 0.08, ease: [0.16, 1, 0.3, 1] }}>{w}</motion.span>
      ))}
    </>
  );
}

function Escena({ inicio }: { inicio: Fase }) {
  const reducido = useReducedMotion();
  const [fase, setFase] = useState<Fase>(reducido ? "marca" : inicio);
  useEffect(() => {
    if (reducido || inicio === "marca") return;
    const t = setTimeout(() => setFase("marca"), T_MARCA);
    return () => clearTimeout(t);
  }, [reducido, inicio]);

  return (
    <div className="relative aspect-[16/7] min-h-[300px] w-full overflow-hidden rounded-card bg-[#f4f1ee]">
      <div aria-hidden className="absolute inset-0 bg-[radial-gradient(60%_80%_at_50%_45%,#fff,rgba(255,255,255,0)),radial-gradient(40%_50%_at_85%_100%,rgba(251,146,60,.14),transparent)]" />
      <svg aria-hidden viewBox="0 0 1600 700" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full">
        <defs>
          <linearGradient id="naranja" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fb923c" /><stop offset="1" stopColor="#c2410c" /></linearGradient>
          <filter id="difumina"><feGaussianBlur stdDeviation="7" /></filter>
          <filter id="grano" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="4" result="r" /><feColorMatrix in="r" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 1.4 -0.45" result="p" /><feComposite in="p" in2="SourceGraphic" operator="in" /></filter>
        </defs>
        {!reducido && <><Masa lado={-1} fase={fase} /><Masa lado={1} fase={fase} /></>}
      </svg>

      <AnimatePresence mode="wait">
        {fase === "abre" ? (
          <motion.h2 key="titular" exit={{ opacity: 0, y: -22, filter: "blur(12px)", transition: { duration: 0.5 } }}
            className="absolute inset-0 grid place-content-center px-8 text-center text-[clamp(26px,4.2vw,46px)] font-semibold leading-[1.15] tracking-tight text-ink">
            <span className="block"><Palabras palabras={L1} base={1.1} /></span>
            <span className="block"><Palabras palabras={L2} base={2.5} /></span>
          </motion.h2>
        ) : (
          <motion.div key="marca" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4 }} className="absolute inset-0 flex flex-col items-center justify-center gap-5 px-6">
            <motion.div className="flex items-center gap-5" initial={{ opacity: 0, y: 20, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: "spring", stiffness: 200, damping: 22, delay: 0.1 }}>
              <div className="flex items-center">
                {["Claude", "GPT", "Cursor", "Codex"].map((n, i) => (
                  <motion.span key={n} className="-ml-3 grid size-12 place-items-center rounded-full border-2 border-white bg-white text-[11px] font-semibold shadow-[0_6px_18px_-8px_rgba(28,25,23,.45)] first:ml-0"
                    initial={{ opacity: 0, x: -14 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 + i * 0.07 }} style={{ zIndex: 4 - i }}>
                    {n === "Claude" ? <MarcaAgente nombre={n} className="size-8" /> : n.slice(0, 2)}
                  </motion.span>
                ))}
              </div>
              <span className="text-2xl text-ink-40">×</span>
              <Logo width={190} />
            </motion.div>
            <motion.span className="inline-flex items-center gap-2 rounded-full border border-white bg-white/60 px-4 py-2 text-sm shadow-[0_0_0_6px_rgba(251,146,60,.12),0_10px_30px_-12px_rgba(194,65,12,.45)] backdrop-blur"
              initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.55, type: "spring", stiffness: 240, damping: 20 }}>
              <Plug className="size-4 text-[#c2410c]" /> Configuración → Agentes IA
            </motion.span>
            <motion.p className="text-lg text-ink-60" initial={{ opacity: 0, filter: "blur(8px)" }} animate={{ opacity: 1, filter: "blur(0px)" }} transition={{ delay: 0.9, duration: 0.7 }}>
              Es hora de ordenar tus <span className="text-ink-40">números.</span>
            </motion.p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function InvitacionMcp({ inicio = "abre" }: { inicio?: Fase }) {
  const [ciclo, setCiclo] = useState(0);
  return (
    <div className="relative">
      <Escena key={ciclo} inicio={inicio} />
      <button type="button" onClick={() => setCiclo((c) => c + 1)} aria-label="Ver la animación de nuevo"
        className="absolute bottom-3 right-3 grid size-8 place-items-center rounded-full bg-white/70 text-ink-60 shadow-sm backdrop-blur transition hover:bg-white hover:text-ink"><RotateCcw className="size-4" /></button>
    </div>
  );
}
