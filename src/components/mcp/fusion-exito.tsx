"use client";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check } from "lucide-react";
import { useEffect, useState } from "react";
import { LogoMark } from "@/components/brand/logo";
import { MarcaAgente } from "@/components/mcp/conector";

// Secuencia de éxito en tres tiempos: los dos logos vuelan hacia el centro (volar), chocan y se funden con una
// onda expansiva y chispas (fusion), y la fusión se abre en la tarjeta de conexión lograda (exito).
export const DURACION_FUSION_MS = 4800;
type Fase = "volar" | "fusion" | "exito";
const T_FUSION = 1050;
const T_EXITO = 2000;

const COLORES = ["#fb923c", "#c2410c", "#fdba74", "#2e9e6a", "#ffffff", "#fbbf24"];
// Chispas con posiciones fijas (sin azar en el render): el ángulo, el alcance y el tamaño salen del índice.
const CHISPAS = Array.from({ length: 30 }, (_, i) => {
  const a = (i / 30) * Math.PI * 2 + (i % 3) * 0.09;
  const d = 150 + ((i * 53) % 130);
  return { x: Math.cos(a) * d, y: Math.sin(a) * d, s: 6 + ((i * 7) % 9), c: COLORES[i % COLORES.length], r: i % 2 ? 1 : 0.6 };
});

function Emblema({ cliente }: { cliente: string }) {
  return (
    <div className="relative mx-auto grid size-[92px] place-items-center">
      <motion.span aria-hidden className="absolute inset-0 rounded-full bg-[radial-gradient(closest-side,rgba(46,158,106,.35),transparent)]"
        initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: [0.4, 1.5, 1.25], opacity: [0, 1, 0.7] }} transition={{ duration: 0.9, ease: "easeOut" }} />
      <svg viewBox="0 0 92 92" className="absolute inset-0" aria-hidden>
        <motion.circle cx="46" cy="46" r="42" fill="none" stroke="url(#anillo)" strokeWidth="4" strokeLinecap="round" initial={{ pathLength: 0, rotate: -90 }} animate={{ pathLength: 1 }} style={{ transformOrigin: "46px 46px", rotate: -90 }} transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }} />
        <defs><linearGradient id="anillo" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fb923c" /><stop offset="1" stopColor="#c2410c" /></linearGradient></defs>
      </svg>
      <motion.div initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 300, damping: 18, delay: 0.1 }} className="relative flex items-center">
        <span className="grid size-[46px] place-items-center rounded-full border border-line bg-white shadow-sm"><MarcaAgente nombre={cliente} className="size-7" /></span>
        <span className="-ml-3 grid size-[46px] place-items-center rounded-full bg-ink shadow-sm"><LogoMark size={26} dark /></span>
      </motion.div>
      <motion.span className="absolute -bottom-1 -right-1 grid size-8 place-items-center rounded-full bg-[#2e9e6a] text-white ring-4 ring-white"
        initial={{ scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 420, damping: 16, delay: 0.55 }}>
        <Check className="size-4" strokeWidth={3.5} />
      </motion.span>
    </div>
  );
}

export function FusionExito({ cliente, empresa, inicio = "volar" }: { cliente: string; empresa: string; inicio?: Fase }) {
  const reducido = useReducedMotion();
  const [fase, setFase] = useState<Fase>(reducido ? "exito" : inicio);

  useEffect(() => {
    if (reducido) return;
    const a = setTimeout(() => setFase((f) => (f === "volar" ? "fusion" : f)), T_FUSION);
    const b = setTimeout(() => setFase("exito"), inicio === "fusion" ? T_EXITO - T_FUSION : T_EXITO);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [reducido, inicio]);

  const juntos = fase !== "volar";
  return (
    <motion.div role="status" aria-live="polite" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.35 }}
      className="fixed inset-0 z-50 grid place-items-center overflow-hidden bg-ink/70 backdrop-blur-md">
      {/* Luz de fondo que respira con cada fase. */}
      <motion.div aria-hidden className="absolute size-[720px] rounded-full bg-[radial-gradient(closest-side,rgba(251,146,60,.55),rgba(194,65,12,.18)_55%,transparent)]"
        initial={{ scale: 0.2, opacity: 0 }} animate={{ scale: fase === "volar" ? 0.7 : 1.35, opacity: fase === "volar" ? 0.55 : fase === "fusion" ? 1 : 0.6 }} transition={{ duration: 0.9, ease: "easeOut" }} />

      <div className="relative grid size-0 place-items-center">
        {/* Los dos logos se acercan, aceleran y chocan. */}
        {(["agente", "contaduria"] as const).map((quien) => {
          const lado = quien === "agente" ? -1 : 1;
          return (
            <motion.div key={quien} className={`absolute grid size-24 place-items-center rounded-[28px] ${quien === "agente" ? "border border-line bg-white" : "bg-ink ring-1 ring-white/10"} shadow-[0_20px_60px_-10px_rgba(251,146,60,.65)]`}
              initial={{ x: lado * 340, rotate: lado * 14, scale: 0.7, opacity: 0 }}
              animate={juntos ? { x: 0, rotate: 0, scale: 0.15, opacity: 0, transition: { duration: 0.22, ease: "easeIn" } } : { x: lado * 54, rotate: 0, scale: 1, opacity: 1, transition: { type: "spring", stiffness: 70, damping: 13, mass: 1.1 } }}>
              {quien === "agente" ? <MarcaAgente nombre={cliente} className="size-14" /> : <LogoMark size={52} dark />}
            </motion.div>
          );
        })}
        {/* Estela de luz entre ambos mientras se atraen. */}
        {fase === "volar" && <motion.span aria-hidden className="absolute h-1 w-40 rounded-full bg-gradient-to-r from-transparent via-[#fb923c] to-transparent blur-[1px]" initial={{ scaleX: 0, opacity: 0 }} animate={{ scaleX: [0, 1, 0.3], opacity: [0, 1, 1] }} transition={{ duration: 1, ease: "easeInOut" }} />}

        {juntos && (
          <>
            {/* Destello blanco del choque. */}
            <motion.span aria-hidden className="pointer-events-none fixed inset-0 bg-white" initial={{ opacity: 0.85 }} animate={{ opacity: 0 }} transition={{ duration: 0.55, ease: "easeOut" }} />
            {/* Ondas expansivas. */}
            {[0, 0.12, 0.26].map((d, i) => (
              <motion.span key={d} aria-hidden className="absolute size-24 rounded-full border-2" style={{ borderColor: i === 1 ? "#2e9e6a" : "#fb923c" }}
                initial={{ scale: 0.3, opacity: 0.9 }} animate={{ scale: 7 + i * 1.5, opacity: 0 }} transition={{ duration: 1.3, delay: d, ease: [0.16, 1, 0.3, 1] }} />
            ))}
            {/* Chispas. */}
            {CHISPAS.map((c, i) => (
              <motion.span key={i} aria-hidden className="absolute rounded-full" style={{ width: c.s, height: c.s, background: c.c, boxShadow: `0 0 ${c.s * 2}px ${c.c}` }}
                initial={{ x: 0, y: 0, scale: 1, opacity: 1 }} animate={{ x: c.x, y: c.y + 30, scale: 0.2, opacity: 0 }} transition={{ duration: 1.1 + c.r * 0.5, ease: [0.1, 0.8, 0.2, 1] }} />
            ))}
          </>
        )}

        {/* El núcleo fusionado late un instante antes de abrirse en la tarjeta. */}
        {fase === "fusion" && (
          <motion.div aria-hidden className="absolute grid size-32 place-items-center rounded-full bg-gradient-to-br from-[#fdba74] via-[#fb923c] to-[#c2410c] shadow-[0_0_90px_20px_rgba(251,146,60,.75)]"
            initial={{ scale: 0 }} animate={{ scale: [0, 1.4, 1] }} transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}>
            <motion.div className="flex items-center" initial={{ gap: 40, rotate: -20 }} animate={{ gap: 0, rotate: 0 }} transition={{ duration: 0.6, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}>
              <span className="grid size-[58px] place-items-center rounded-full bg-white shadow-md"><MarcaAgente nombre={cliente} className="size-9" /></span>
              <span className="-ml-4 grid size-[58px] place-items-center rounded-full bg-ink shadow-md"><LogoMark size={32} dark /></span>
            </motion.div>
          </motion.div>
        )}
      </div>

      <AnimatePresence>
        {fase === "exito" && (
          <motion.div key="tarjeta" initial={{ opacity: 0, y: 70, scale: 0.6, filter: "blur(10px)" }} animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
            transition={{ type: "spring", stiffness: 260, damping: 19 }}
            className="relative w-full max-w-sm overflow-hidden rounded-[28px] bg-white px-7 pb-7 pt-8 text-center shadow-[0_40px_120px_-20px_rgba(251,146,60,.7),0_0_0_1px_rgba(0,0,0,.05)]">
            <motion.span aria-hidden className="absolute inset-x-0 top-0 h-1 origin-left bg-gradient-to-r from-[#c2410c] via-[#fb923c] to-[#2e9e6a]" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.8, delay: 0.1 }} />
            <Emblema cliente={cliente} />
            <motion.h2 className="mt-5 text-[22px] font-semibold leading-7" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }}>
              ¡MCP conectado <span className="bg-gradient-to-r from-[#c2410c] to-[#2e9e6a] bg-clip-text text-transparent">correctamente</span>!
            </motion.h2>
            <motion.p className="mt-1.5 text-ink-60" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.45 }}>
              {cliente} ya puede consultar los datos de {empresa}.
            </motion.p>
            <div className="mt-4 flex justify-center gap-2">
              {["Solo lectura", "Revocable", "Con registro"].map((t, i) => (
                <motion.span key={t} className="rounded-full bg-wash px-3 py-1 text-xs font-medium" initial={{ opacity: 0, scale: 0.7, y: 8 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ type: "spring", stiffness: 380, damping: 20, delay: 0.6 + i * 0.1 }}>{t}</motion.span>
              ))}
            </div>
            <motion.div className="mt-5" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.9 }}>
              <div className="h-1 overflow-hidden rounded-full bg-wash"><motion.div className="h-full rounded-full bg-gradient-to-r from-[#fb923c] to-[#2e9e6a]" initial={{ width: 0 }} animate={{ width: "100%" }} transition={{ duration: (DURACION_FUSION_MS - T_EXITO - 1000) / 1000, ease: "linear", delay: 0.9 }} /></div>
              <p className="mt-2 text-xs text-ink-40">Volviendo a {cliente}…</p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
