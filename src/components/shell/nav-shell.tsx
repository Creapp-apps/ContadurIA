"use client";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { CargandoSeccion } from "./cargando";
import { NavFlotante } from "./nav-flotante";
import { anchoStore, modoStore } from "./nav-store";

// Ritmo de la transición entre secciones (ms). Ajustable acá.
export const CARGA_MS = 1300;      // los bloques se juntan y cobran fuerza
export const DESPLIEGUE_MS = 650;  // los bloques se despliegan hasta su lugar
export const REVELA_MS = 450;      // se funde con la pantalla real, que se arma sola

type Fase = "listo" | "cargando" | "desplegar" | "revelar";

export function NavShell({ empresa, email, children }: { empresa: string; email: string; children: React.ReactNode }) {
  const pathname = usePathname();
  const modo = modoStore.useValor();
  const ancho = anchoStore.useValor();
  const reducido = !!useReducedMotion();
  const [ruta, setRuta] = useState(pathname);
  const [fase, setFase] = useState<Fase>("listo");
  if (pathname !== ruta) { setRuta(pathname); setFase(reducido ? "listo" : "cargando"); }

  useEffect(() => {
    const siguiente: Partial<Record<Fase, [Fase, number]>> = { cargando: ["desplegar", CARGA_MS], desplegar: ["revelar", DESPLIEGUE_MS], revelar: ["listo", REVELA_MS] };
    const paso = siguiente[fase];
    if (!paso) return;
    const t = setTimeout(() => setFase(paso[0]), paso[1]);
    return () => clearTimeout(t);
  }, [fase]);

  const lateral = modo === "lateral";
  const mostrarPagina = fase === "listo" || fase === "revelar";

  return (
    <div className="flex h-full">
      <NavFlotante empresa={empresa} email={email} />
      <motion.div aria-hidden initial={false} animate={{ width: lateral ? (ancho === "colapsado" ? 92 : 256) : 0 }} transition={{ type: "spring", stiffness: 260, damping: 30 }} className="shrink-0" />
      <motion.div initial={false} animate={{ paddingBottom: lateral ? 0 : 96 }} transition={{ type: "spring", stiffness: 260, damping: 30 }} className="relative flex min-w-0 flex-1">
        {mostrarPagina && (
          <motion.div key={pathname} initial={{ opacity: 0, y: 16, scale: 0.985 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }} className="flex min-w-0 flex-1">
            {children}
          </motion.div>
        )}
        <AnimatePresence>
          {fase !== "listo" && (
            <motion.div key="carga" className="absolute inset-0 z-20 bg-white" initial={{ opacity: 1 }} animate={{ opacity: fase === "revelar" ? 0 : 1 }} exit={{ opacity: 0 }} transition={{ duration: REVELA_MS / 1000, ease: "easeOut" }}>
              <CargandoSeccion fase={fase === "cargando" ? "cargando" : "desplegar"} ruta={pathname} fondo={false} />
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
