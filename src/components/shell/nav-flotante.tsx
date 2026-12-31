"use client";
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring, useTransform, type MotionValue } from "motion/react";
import { LogOut, PanelBottom, PanelLeft, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { bienvenida } from "@/lib/bienvenida";
import { salir } from "@/app/login/actions";
import { Logo, LogoMark } from "@/components/brand/logo";
import { cn } from "@/lib/utils";
import { DolarIndicador } from "./dolar-indicador";
import { GRUPOS, esActivo, type ItemNav } from "./nav-datos";
import { anchoStore, modoStore, type Modo } from "./nav-store";
import { useNovedades, visto } from "./proyectil";

const MUELLE = { type: "spring", stiffness: 260, damping: 30 } as const;
const LEJOS = 1e6;

function ItemDock({ it, activo, modo, colapsado, mouseX, pendientes }: { pendientes: number; it: ItemNav; activo: boolean; modo: Modo; colapsado: boolean; mouseX: MotionValue<number> }) {
  const ref = useRef<HTMLAnchorElement>(null);
  const inferior = modo === "inferior";
  // Efecto dock: el ícono crece según la cercanía del mouse (solo en la barra inferior).
  const distancia = useTransform(mouseX, (x) => { const b = ref.current?.getBoundingClientRect(); return b ? x - (b.x + b.width / 2) : LEJOS; });
  const escala = useSpring(useTransform(distancia, [-120, 0, 120], [1, 1.45, 1]), { stiffness: 420, damping: 28 });
  const alza = useTransform(escala, [1, 1.45], [0, -9]);
  const mostrarTexto = !inferior && !colapsado;
  const novedades = useNovedades(it.href);
  useEffect(() => { if (activo) visto(it.href); }, [activo, novedades, it.href]);
  // Con el menú scrolleado, la sección en la que estás queda a la vista.
  useEffect(() => { if (activo && !inferior) ref.current?.scrollIntoView({ block: "nearest" }); }, [activo, inferior]);
  // En el lateral colapsado el nombre va fuera del menú: adentro lo recortaría el scroll.
  const [punta, setPunta] = useState<{ x: number; y: number } | null>(null);
  const señalar = () => { const b = ref.current?.getBoundingClientRect(); if (b && !inferior && colapsado) setPunta({ x: b.right + 12, y: b.top + b.height / 2 }); };
  const soltar = () => setPunta(null);
  // Los pendientes (reclamos abiertos) no se apagan por entrar a la sección.
  const nuevos = pendientes || novedades;

  return (
    <motion.div layout="position" transition={MUELLE} onMouseEnter={señalar} onMouseLeave={soltar} onFocus={señalar} onBlur={soltar} className={cn("group relative flex-none", inferior ? "size-11" : "h-9 w-full")}>
      <motion.div style={inferior ? { scale: escala, y: alza } : undefined} className="h-full w-full">
        <Link ref={ref} href={it.href} data-nav={it.href} aria-label={nuevos ? `${it.label}, ${nuevos} ${pendientes ? "pendiente" : "nuevo"}${nuevos > 1 ? "s" : ""}` : it.label} aria-current={activo ? "page" : undefined}
          className={cn("group/item relative flex h-full w-full items-center overflow-hidden rounded-xl outline-none transition-[color,background-color,transform,box-shadow] duration-200 focus-visible:ring-2 focus-visible:ring-ink/30",
            inferior ? "justify-center" : "gap-3 pl-3 pr-3", activo ? "text-white hover:-translate-y-px hover:shadow-[0_10px_22px_rgba(28,25,23,.34)]" : "text-ink-60 hover:bg-[#c2410c]/[.07] hover:text-[#c2410c] active:scale-[.98]")}>
          {activo && <motion.span layoutId="nav-activo" transition={MUELLE} className="absolute inset-0 rounded-xl bg-ink shadow-[0_6px_16px_rgba(28,25,23,.28)]" />}
          {/* Brillo naranja que barre el ítem activo al pasar el mouse. */}
          {activo && <span aria-hidden className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-[#fb923c]/25 to-transparent transition-transform duration-700 group-hover/item:translate-x-full" />}
          <it.icon className={cn("relative size-[18px] flex-none transition-transform duration-200", activo ? "group-hover/item:scale-110" : "group-hover/item:-rotate-6 group-hover/item:scale-110")} strokeWidth={1.75} />
          {!inferior && (
            <span aria-hidden={colapsado} className={cn("relative flex-1 whitespace-nowrap transition-[opacity,transform] duration-200", colapsado ? "-translate-x-2 opacity-0" : "opacity-100 delay-75 group-hover/item:translate-x-0.5")}>{it.label}</span>
          )}
        </Link>
      </motion.div>
      <AnimatePresence>
        {nuevos > 0 && (
          <motion.span aria-hidden initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: "spring", stiffness: 600, damping: 14 }}
            className={cn("pointer-events-none absolute z-10", mostrarTexto ? "right-3 top-2" : "-right-1 -top-1")}>
            <motion.span animate={{ scale: [1, 1.9], opacity: [0.6, 0] }} transition={{ duration: 1.4, repeat: Infinity, ease: "easeOut" }} className="absolute inset-0 rounded-full bg-[#c2410c]" />
            <motion.span key={nuevos} initial={{ scale: 1.8 }} animate={{ scale: [1, 1.15, 1] }} transition={{ duration: 1.4, repeat: Infinity }}
              className="relative grid h-5 min-w-5 place-items-center rounded-full bg-[#c2410c] px-1 text-[11px] font-semibold tabular-nums text-white shadow-[0_2px_8px_rgba(194,65,12,.5)]">{nuevos}</motion.span>
          </motion.span>
        )}
      </AnimatePresence>
      {inferior && (
        <span role="tooltip" className={cn("pointer-events-none absolute z-40 whitespace-nowrap rounded-lg bg-ink px-2.5 py-1.5 text-xs text-white opacity-0 shadow-lg transition-all duration-150 group-hover:opacity-100 group-focus-within:opacity-100",
          "bottom-full left-1/2 mb-4 -translate-x-1/2 translate-y-1 group-hover:translate-y-0")}>{it.label}</span>
      )}
      {punta && !inferior && colapsado && createPortal(
        <motion.span role="tooltip" initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.15 }} style={{ left: punta.x, top: punta.y, translate: "0 -50%" }}
          className="pointer-events-none fixed z-50 whitespace-nowrap rounded-lg bg-ink px-2.5 py-1.5 text-xs text-white shadow-lg">{it.label}</motion.span>, document.body)}
    </motion.div>
  );
}

function Boton({ onClick, label, atajo, llamar, children }: { onClick: () => void; label: string; atajo?: string; /** Late en naranja para que se note dónde se abre el menú. */ llamar?: boolean; children: React.ReactNode }) {
  const quieto = !!useReducedMotion();
  const boton = (
    <motion.button layout="position" transition={MUELLE} type="button" onClick={onClick} aria-label={label} title={atajo ? `${label} (${atajo})` : label} whileTap={{ scale: 0.9 }}
      className={cn("grid size-8 flex-none place-items-center rounded-xl outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ink/30",
        llamar ? "relative bg-[#ea580c] text-white hover:bg-[#c2410c]" : "text-ink-60 hover:bg-[#c2410c]/[.08] hover:text-[#c2410c]")}>
      {children}
    </motion.button>
  );
  if (!llamar) return boton;
  return (
    <motion.span className="relative flex flex-none rounded-xl" animate={quieto ? undefined : { scale: [1, 1.12, 1] }} transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}>
      {!quieto && <motion.span aria-hidden className="pointer-events-none absolute inset-0 rounded-xl bg-[#fb923c]" animate={{ scale: [1, 1.7], opacity: [0.7, 0] }} transition={{ duration: 1.2, repeat: Infinity, ease: "easeOut" }} />}
      {boton}
    </motion.span>
  );
}

export function NavFlotante({ empresa, email, pendientes }: { empresa: string; email: string; pendientes: Record<string, number> }) {
  const pathname = usePathname();
  const modo = modoStore.useValor();
  const ancho = anchoStore.useValor();
  const inferior = modo === "inferior";
  const colapsado = !inferior && ancho === "colapsado";
  const mouseX = useMotionValue(LEJOS);
  // El alto del menú se mide y se anima con un resorte propio: así los íconos nunca se estiran ni se corren al colapsar.
  const contenido = useRef<HTMLDivElement>(null);
  const [alto, setAlto] = useState<number | null>(null);
  const [cambiandoModo, setCambiandoModo] = useState(false);
  const [, start] = useTransition();
  const reducido = !!useReducedMotion();
  // La despedida nace del propio botón y cubre la pantalla mientras se cierra la sesión.
  const cerrarSesion = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!reducido) { const b = e.currentTarget.getBoundingClientRect(); bienvenida.iniciar({ rect: { top: b.top, left: b.left, width: b.width, height: b.height }, empresa, variante: "despedida" }); }
    start(async () => { await salir(); });
  };

  const alternarAncho = () => anchoStore.set(anchoStore.leer() === "colapsado" ? "expandido" : "colapsado");
  const alternarModo = () => { setCambiandoModo(true); modoStore.set(modoStore.leer() === "lateral" ? "inferior" : "lateral"); setTimeout(() => setCambiandoModo(false), 1000); };

  useEffect(() => {
    const el = contenido.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setAlto(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      const k = e.key.toLowerCase();
      if (k === "b" && modoStore.leer() === "lateral") { e.preventDefault(); alternarAncho(); }
      if (k === "j") { e.preventDefault(); alternarModo(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const Colapsar = colapsado ? PanelLeftOpen : PanelLeftClose;

  const controles = (
    <>
      {!inferior && <Boton onClick={alternarAncho} llamar={colapsado} label={colapsado ? "Expandir menú" : "Colapsar menú"} atajo="Ctrl/⌘ B"><Colapsar className="size-[18px]" strokeWidth={1.75} /></Boton>}
      <Boton onClick={alternarModo} label={inferior ? "Barra lateral" : "Barra inferior"} atajo="Ctrl/⌘ J">
        {inferior ? <PanelLeft className="size-[18px]" strokeWidth={1.75} /> : <PanelBottom className="size-[18px]" strokeWidth={1.75} />}
      </Boton>
    </>
  );

  return (
    <div className={cn("pointer-events-none fixed inset-0 z-30 flex", inferior ? "items-end justify-center p-4" : "items-start justify-start p-3")}>
      <motion.nav layout={cambiandoModo} initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1, height: inferior || alto === null ? "auto" : alto + 2 }}
        transition={{ layout: MUELLE, opacity: { duration: 0.4 }, scale: { duration: 0.4 }, height: inferior || cambiandoModo || alto === null ? { duration: 0 } : MUELLE }}
        style={{ borderRadius: 24 }} aria-label="Navegación principal"
        onMouseMove={(e) => inferior && mouseX.set(e.clientX)} onMouseLeave={() => mouseX.set(LEJOS)}
        className={cn("pointer-events-auto border border-black/[.06] bg-white/85 shadow-[0_12px_48px_rgba(28,25,23,.14),0_2px_6px_rgba(28,25,23,.06)] backdrop-blur-2xl",
          inferior ? "max-w-full overflow-y-clip" : "max-h-full overflow-y-auto overflow-x-hidden overscroll-contain [scrollbar-width:thin]",
          !inferior && cn("transition-[width] duration-500 ease-[cubic-bezier(.16,1,.3,1)]", colapsado ? "w-[68px]" : "w-[232px]"))}>
       <div ref={contenido} className={cn("flex", inferior ? "flex-row flex-wrap items-center justify-center gap-1 p-2" : "flex-col gap-1 p-3")}>

        {/* En lateral, logo y controles quedan fijos arriba aunque la lista tenga scroll. */}
        <div className={cn("flex flex-none", inferior ? "items-center px-2" : "sticky top-0 z-20 -mx-3 -mt-3 bg-white px-3 pb-1 pt-3", !inferior && (colapsado ? "flex-col items-center gap-2" : "items-center justify-between pl-[19px]"))}>
          {inferior || colapsado ? <LogoMark size={28} /> : <Logo width={118} />}
          {!inferior && <div className={cn("flex items-center", colapsado ? "flex-col gap-2" : "gap-0.5")}>{controles}</div>}
        </div>

        {GRUPOS.map((g, gi) => (
          <div key={g.titulo} className="contents">
            <AnimatePresence initial={false} mode="popLayout">
              {inferior ? (
                <motion.span key="v" layout="position" initial={{ opacity: 0, scaleY: 0 }} animate={{ opacity: 1, scaleY: 1 }} exit={{ opacity: 0 }} className="mx-1 h-6 w-px flex-none bg-line" />
              ) : colapsado ? (
                gi > 0 ? <motion.span key="h" layout="position" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="mx-2 my-2 h-px flex-none bg-line" /> : null
              ) : (
                <motion.div key="t" layout="position" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="px-3 pb-1 pt-3 text-xs text-ink-40">{g.titulo}</motion.div>
              )}
            </AnimatePresence>
            {g.items.map((it) => <ItemDock key={it.href} it={it} activo={esActivo(it.href, pathname)} modo={modo} colapsado={colapsado} mouseX={mouseX} pendientes={pendientes[it.href] ?? 0} />)}
          </div>
        ))}

        {inferior && <div className="mx-1 h-6 w-px flex-none bg-line" />}

        <DolarIndicador compacto={inferior || colapsado} />

        <motion.div layout="position" transition={MUELLE} className={cn("flex flex-none", inferior ? "flex-row items-center gap-0.5" : "flex-col gap-1 border-t border-line pt-3 mt-2")}>
          <AnimatePresence initial={false}>
            {!inferior && !colapsado && (
              <motion.div key="emp" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.25 }} className="min-w-0 overflow-hidden px-3 pb-1">
                <div className="truncate font-medium">{empresa}</div><div className="truncate text-xs text-ink-40">{email}</div>
              </motion.div>
            )}
          </AnimatePresence>
          <div className={cn("flex", inferior ? "flex-row gap-0.5" : colapsado ? "flex-col items-center gap-1" : "flex-row items-center justify-between px-1")}>
            {inferior && controles}
            <motion.button layout="position" transition={MUELLE} type="button" onClick={cerrarSesion} aria-label="Cerrar sesión" title="Cerrar sesión" whileTap={{ scale: 0.9 }}
              className="group/salir grid size-9 flex-none place-items-center rounded-xl text-ink-60 outline-none transition-colors hover:bg-[#c2410c]/10 hover:text-[#c2410c] focus-visible:ring-2 focus-visible:ring-ink/30">
              <LogOut className="size-[18px] transition-transform duration-200 group-hover/salir:translate-x-0.5" strokeWidth={1.75} />
            </motion.button>
          </div>
        </motion.div>
       </div>
      </motion.nav>
    </div>
  );
}
