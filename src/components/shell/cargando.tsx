"use client";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { seccionDe } from "./nav-datos";

export type FaseCarga = "cargando" | "desplegar";

// Bloques = el esqueleto de una pantalla típica (posiciones en % del área de contenido).
const BLOQUES = [
  { l: 0, t: 0, w: 24, h: 15, tono: "bg-snow-blue" }, { l: 25.33, t: 0, w: 24, h: 15, tono: "bg-[#ffedd5]" },
  { l: 50.67, t: 0, w: 24, h: 15, tono: "bg-snow-violet" }, { l: 76, t: 0, w: 24, h: 15, tono: "bg-snow-green" },
  { l: 0, t: 18, w: 66, h: 44, tono: "bg-snow-yellow/70" }, { l: 68, t: 18, w: 32, h: 44, tono: "bg-snow-red/70" },
  { l: 0, t: 65, w: 100, h: 35, tono: "bg-[#f5f5f4]" },
] as const;

const INICIO: Record<string, string> = {
  "/": "Armando tu resumen…", "/proveedores": "Llamando a los proveedores…", "/pedidos": "Revisando los pedidos de compra…",
  "/informes": "Sumando todas las compras…",
  "/ventas": "Sumando las ventas…",
  "/control": "Revisando lo que llegó…",
  "/cuentas": "Cruzando compras con pagos…",
  "/facturas": "Buscando qué factura falta…",
  "/reclamos": "Buscando lo que hay que reclamar…",
  "/stock": "Contando lo que hay en el depósito…", "/reposicion": "Viendo qué hay que pedir…", "/costos": "Calculando el costo real de cada mate…", "/impuestos": "Separando IVA de percepciones…",
  "/pagos": "Mirando qué vence esta semana…", "/auditoria": "Leyendo el historial de cambios…", "/configuracion": "Preparando tu configuración…",
};
const GENERALES = [
  "Ordenando tus números…", "Contando hasta el último centavo…", "Verificando que el IVA cierre…", "Poniendo en fila a los proveedores…",
  "Afilando el lápiz del contador…", "Persiguiendo percepciones de IIBB…", "Cruzando facturas con remitos…", "Casi listo, falta el último decimal…",
];
const clave = (p: string) => (p === "/" ? "/" : "/" + p.split("/")[1]);

export function CargandoSeccion({ fase, ruta, fondo = true }: { fase: FaseCarga; ruta: string; fondo?: boolean }) {
  const reducido = !!useReducedMotion();
  const [i, setI] = useState(0);
  const mensajes = [INICIO[clave(ruta)] ?? `Cargando ${seccionDe(ruta).toLowerCase()}…`, ...GENERALES];

  useEffect(() => {
    const t = setInterval(() => setI((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, []);

  return (
    <div role="status" aria-live="polite" aria-label={`Cargando ${seccionDe(ruta)}`} className={cn("absolute inset-0 overflow-hidden", fondo && "bg-white")}>
      {/* Halo central: crece mientras los bloques cobran fuerza. */}
      <motion.div aria-hidden className="absolute left-1/2 top-1/2 size-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full"
        style={{ background: "radial-gradient(closest-side, rgba(194,65,12,.16), rgba(251,146,60,.06) 55%, transparent)" }}
        initial={{ opacity: 0, scale: 0.5 }} animate={fase === "cargando" ? { opacity: [0.5, 1, 0.65, 1], scale: [0.7, 1, 0.9, 1.08] } : { opacity: 0, scale: 1.6 }}
        transition={fase === "cargando" ? { duration: 2.6, repeat: Infinity, repeatType: "mirror", ease: "easeInOut" } : { duration: 0.6 }} />

      {/* Anillos que se expanden desde el centro. */}
      {!reducido && fase === "cargando" && [0, 0.9].map((d) => (
        <motion.span key={d} aria-hidden className="absolute left-1/2 top-1/2 size-40 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#c2410c]/40"
          initial={{ scale: 0.3, opacity: 0 }} animate={{ scale: [0.3, 2.4], opacity: [0.7, 0] }} transition={{ duration: 1.8, delay: d, repeat: Infinity, ease: "easeOut" }} />
      ))}

      <div className="absolute inset-6 [container-type:size]">
        {BLOQUES.map((b, n) => {
          const dx = 50 - (b.l + b.w / 2), dy = 50 - (b.t + b.h / 2);
          const ang = (n / BLOQUES.length) * Math.PI * 2;
          const juntos = { x: `${dx}cqw`, y: `${dy}cqh`, scale: 0.22, rotate: 0, opacity: 1 };
          return (
            <motion.div key={n} aria-hidden style={{ left: `${b.l}%`, top: `${b.t}%`, width: `${b.w}%`, height: `${b.h}%` }}
              className={cn("absolute overflow-hidden rounded-card border border-black/[.04]", b.tono)}
              initial={{ ...juntos, scale: 0, opacity: 0 }}
              animate={fase === "cargando"
                ? reducido ? juntos : {
                  x: [`${dx}cqw`, `${dx + Math.cos(ang) * 2.2}cqw`, `${dx}cqw`], y: [`${dy}cqh`, `${dy + Math.sin(ang) * 4}cqh`, `${dy}cqh`],
                  scale: [0.1, 0.3, 0.25, 0.33, 0.25], rotate: [0, (n % 2 ? 1 : -1) * 7, 0], opacity: 1,
                }
                : { x: "0cqw", y: "0cqh", scale: 1, rotate: 0, opacity: 1 }}
              transition={fase === "cargando"
                ? { x: { duration: 2.4, repeat: Infinity, ease: "easeInOut", delay: n * 0.1 }, y: { duration: 2.4, repeat: Infinity, ease: "easeInOut", delay: n * 0.1 },
                    scale: { duration: 2.6, repeat: Infinity, repeatType: "mirror", ease: "easeInOut", delay: n * 0.07 }, rotate: { duration: 2.8, repeat: Infinity, ease: "easeInOut", delay: n * 0.12 }, opacity: { duration: 0.4, delay: n * 0.05 } }
                : { type: "spring", stiffness: 150, damping: 19, delay: n * 0.05 }}>
              {/* Líneas de "contenido" que aparecen cuando el bloque ya se desplegó. */}
              <motion.div className="space-y-2 p-4" initial={{ opacity: 0 }} animate={{ opacity: fase === "desplegar" ? 1 : 0 }} transition={{ delay: fase === "desplegar" ? 0.25 + n * 0.04 : 0 }}>
                <div className="h-2.5 w-2/5 rounded-full bg-black/10" />
                <div className="h-2.5 w-3/5 rounded-full bg-black/[.06]" />
              </motion.div>
              {/* Brillo que barre el bloque mientras carga. */}
              {fase === "cargando" && !reducido && (
                <motion.span aria-hidden className="absolute inset-y-0 w-1/2 bg-gradient-to-r from-transparent via-white/70 to-transparent"
                  initial={{ x: "-120%" }} animate={{ x: "320%" }} transition={{ duration: 1.5, repeat: Infinity, delay: n * 0.15, ease: "easeInOut" }} />
              )}
            </motion.div>
          );
        })}
      </div>

      <motion.div className="absolute inset-x-0 top-[calc(50%+96px)] grid place-items-center" animate={{ opacity: fase === "cargando" ? 1 : 0, y: fase === "cargando" ? 0 : 8 }} transition={{ duration: 0.3 }}>
        <div className="relative h-7 w-[420px] max-w-full overflow-hidden text-center">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.p key={i % mensajes.length} initial={{ opacity: 0, y: 14, filter: "blur(4px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} exit={{ opacity: 0, y: -14, filter: "blur(4px)" }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }} className="absolute inset-x-0 text-ink-60">{mensajes[i % mensajes.length]}</motion.p>
          </AnimatePresence>
        </div>
        <div className="mt-2 flex gap-1.5" aria-hidden>
          {[0, 1, 2].map((d) => <motion.span key={d} className="size-1.5 rounded-full bg-[#c2410c]" animate={reducido ? undefined : { opacity: [0.25, 1, 0.25], scale: [0.8, 1.2, 0.8] }} transition={{ duration: 1.1, repeat: Infinity, delay: d * 0.18 }} />)}
        </div>
      </motion.div>
    </div>
  );
}

// Para <Suspense fallback>: se ve al entrar directo a una sección o al recargar.
export function Cargando({ ruta = "" }: { ruta?: string }) {
  return <div className="relative min-h-[70vh] flex-1"><CargandoSeccion fase="cargando" ruta={ruta} fondo={false} /></div>;
}
