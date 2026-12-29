"use client";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { bienvenida, useBienvenida } from "@/lib/bienvenida";
import { CargandoSeccion } from "./cargando";
import { NavFlotante } from "./nav-flotante";
import { anchoStore, animStore, modoStore, RITMOS } from "./nav-store";

// El ritmo (completa / ágil / sin transición) se elige en Configuración → Apariencia; ver RITMOS en nav-store.
// Moverse entre subsecciones de Configuración no dispara la transición grande: solo cambiar de sección.
const claveRuta = (p: string) => (p.startsWith("/configuracion") ? "/configuracion" : p);

type Fase = "listo" | "cargando" | "desplegar" | "revelar";

export function NavShell({ empresa, email, pendientes, children }: { pendientes: Record<string, number>; empresa: string; email: string; children: React.ReactNode }) {
  const pathname = usePathname();
  const modo = modoStore.useValor();
  const ancho = anchoStore.useValor();
  const reducidoSO = !!useReducedMotion();
  const anim = animStore.useValor();
  const ritmo = RITMOS[anim];
  const reducido = reducidoSO || !ritmo;
  const [ruta, setRuta] = useState(pathname);
  // Tras el login, la interfaz espera detrás de la bienvenida en "cargando" y se despliega cuando esta se retira.
  const esperando = useBienvenida().espera;
  const [fase, setFase] = useState<Fase>(() => (bienvenida.leer().espera && !reducido ? "cargando" : "listo"));
  if (claveRuta(pathname) !== claveRuta(ruta)) { setRuta(pathname); setFase(reducido ? "listo" : "cargando"); } else if (pathname !== ruta) setRuta(pathname);

  useEffect(() => { bienvenida.listo(); }, []);

  useEffect(() => {
    if (!ritmo || esperando) return;
    const siguiente: Partial<Record<Fase, [Fase, number]>> = { cargando: ["desplegar", ritmo.carga], desplegar: ["revelar", ritmo.despliegue], revelar: ["listo", ritmo.revela] };
    const paso = siguiente[fase];
    if (!paso) return;
    const t = setTimeout(() => setFase(paso[0]), paso[1]);
    return () => clearTimeout(t);
  }, [fase, ritmo, esperando]);

  const lateral = modo === "lateral";
  const mostrarPagina = fase === "listo" || fase === "revelar";

  return (
    <div className="flex h-full">
      <NavFlotante empresa={empresa} email={email} pendientes={pendientes} />
      <motion.div aria-hidden initial={false} animate={{ width: lateral ? (ancho === "colapsado" ? 92 : 256) : 0 }} transition={{ type: "spring", stiffness: 260, damping: 30 }} className="shrink-0" />
      <motion.div initial={false} animate={{ paddingBottom: lateral ? 0 : 96 }} transition={{ type: "spring", stiffness: 260, damping: 30 }} className="relative flex min-w-0 flex-1">
        {mostrarPagina && (
          <motion.div key={claveRuta(pathname)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.35, ease: "easeOut" }} className="despliega-pantalla flex min-w-0 flex-1">
            {children}
          </motion.div>
        )}
        <AnimatePresence>
          {fase !== "listo" && (
            <motion.div key="carga" className="absolute inset-0 z-20 bg-white" initial={{ opacity: 1 }} animate={{ opacity: fase === "revelar" ? 0 : 1 }} exit={{ opacity: 0 }} transition={{ duration: (ritmo?.revela ?? 300) / 1000, ease: "easeOut" }}>
              <CargandoSeccion fase={fase === "cargando" ? "cargando" : "desplegar"} ruta={pathname} fondo={false} />
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
