"use client";
import { AnimatePresence, motion, useMotionValue, useSpring, useTransform, type MotionValue } from "motion/react";
import { LogOut, PanelBottom, PanelLeft, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { salir } from "@/app/login/actions";
import { Logo, LogoMark } from "@/components/brand/logo";
import { cn } from "@/lib/utils";
import { GRUPOS, esActivo, type ItemNav } from "./nav-datos";
import { anchoStore, modoStore, type Modo } from "./nav-store";

const MUELLE = { type: "spring", stiffness: 260, damping: 30 } as const;
const LEJOS = 1e6;

function ItemDock({ it, activo, modo, colapsado, mouseX }: { it: ItemNav; activo: boolean; modo: Modo; colapsado: boolean; mouseX: MotionValue<number> }) {
  const ref = useRef<HTMLAnchorElement>(null);
  const inferior = modo === "inferior";
  // Efecto dock: el ícono crece según la cercanía del mouse (solo en la barra inferior).
  const distancia = useTransform(mouseX, (x) => { const b = ref.current?.getBoundingClientRect(); return b ? x - (b.x + b.width / 2) : LEJOS; });
  const escala = useSpring(useTransform(distancia, [-120, 0, 120], [1, 1.45, 1]), { stiffness: 420, damping: 28 });
  const alza = useTransform(escala, [1, 1.45], [0, -9]);
  const mostrarTexto = !inferior && !colapsado;

  return (
    <motion.div layout="position" transition={MUELLE} className={cn("group relative", inferior ? "size-11" : "h-9 w-full")}>
      <motion.div style={inferior ? { scale: escala, y: alza } : undefined} className="h-full w-full">
        <Link ref={ref} href={it.href} aria-label={it.label} aria-current={activo ? "page" : undefined}
          className={cn("relative flex h-full w-full items-center rounded-xl outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ink/30",
            inferior || colapsado ? "justify-center" : "gap-3 px-3", activo ? "text-white" : "text-ink-60 hover:text-ink", !activo && "hover:bg-black/[.04]")}>
          {activo && <motion.span layoutId="nav-activo" transition={MUELLE} className="absolute inset-0 rounded-xl bg-ink shadow-[0_6px_16px_rgba(28,25,23,.28)]" />}
          <it.icon className="relative size-[18px] flex-none" strokeWidth={1.75} />
          <AnimatePresence initial={false}>
            {mostrarTexto && (
              <motion.span key="t" initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -6 }} transition={{ duration: 0.18 }}
                className="relative flex-1 whitespace-nowrap">{it.label}</motion.span>
            )}
          </AnimatePresence>
        </Link>
      </motion.div>
      {!mostrarTexto && (
        <span role="tooltip" className={cn("pointer-events-none absolute z-40 whitespace-nowrap rounded-lg bg-ink px-2.5 py-1.5 text-xs text-white opacity-0 shadow-lg transition-all duration-150 group-hover:opacity-100 group-focus-within:opacity-100",
          inferior ? "bottom-full left-1/2 mb-4 -translate-x-1/2 translate-y-1 group-hover:translate-y-0" : "left-full top-1/2 ml-3 -translate-y-1/2")}>{it.label}</span>
      )}
    </motion.div>
  );
}

function Boton({ onClick, label, atajo, children }: { onClick: () => void; label: string; atajo?: string; children: React.ReactNode }) {
  return (
    <motion.button layout="position" transition={MUELLE} type="button" onClick={onClick} aria-label={label} title={atajo ? `${label} (${atajo})` : label} whileTap={{ scale: 0.9 }}
      className="grid size-9 flex-none place-items-center rounded-xl text-ink-60 outline-none transition-colors hover:bg-black/[.05] hover:text-ink focus-visible:ring-2 focus-visible:ring-ink/30">
      {children}
    </motion.button>
  );
}

export function NavFlotante({ empresa, email }: { empresa: string; email: string }) {
  const pathname = usePathname();
  const modo = modoStore.useValor();
  const ancho = anchoStore.useValor();
  const inferior = modo === "inferior";
  const colapsado = !inferior && ancho === "colapsado";
  const mouseX = useMotionValue(LEJOS);

  const alternarAncho = () => anchoStore.set(anchoStore.leer() === "colapsado" ? "expandido" : "colapsado");
  const alternarModo = () => modoStore.set(modoStore.leer() === "lateral" ? "inferior" : "lateral");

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

  return (
    <div className={cn("pointer-events-none fixed inset-0 z-30 flex", inferior ? "items-end justify-center p-4" : "items-stretch justify-start p-3")}>
      <motion.nav layout initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ layout: MUELLE, opacity: { duration: 0.4 }, scale: { duration: 0.4 } }}
        style={{ borderRadius: 24 }} aria-label="Navegación principal"
        onMouseMove={(e) => inferior && mouseX.set(e.clientX)} onMouseLeave={() => mouseX.set(LEJOS)}
        className={cn("pointer-events-auto flex border border-black/[.06] bg-white/85 shadow-[0_12px_48px_rgba(28,25,23,.14),0_2px_6px_rgba(28,25,23,.06)] backdrop-blur-2xl",
          inferior ? "flex-row items-center gap-1 p-2" : cn("flex-col gap-1 p-3", colapsado ? "w-[68px]" : "w-[232px]"))}>

        <motion.div layout="position" transition={MUELLE} className={cn("flex flex-none items-center", inferior ? "px-2" : colapsado ? "h-10 justify-center" : "h-10 pl-1")}>
          {inferior || colapsado ? <LogoMark size={28} /> : <Logo width={150} />}
        </motion.div>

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
            {g.items.map((it) => <ItemDock key={it.href} it={it} activo={esActivo(it.href, pathname)} modo={modo} colapsado={colapsado} mouseX={mouseX} />)}
          </div>
        ))}

        <div className={cn(inferior ? "mx-1 h-6 w-px flex-none bg-line" : "mt-auto")} />

        <motion.div layout="position" transition={MUELLE} className={cn("flex flex-none", inferior ? "flex-row items-center gap-0.5" : "flex-col gap-1 border-t border-line pt-3")}>
          {!inferior && !colapsado && (
            <div className="min-w-0 px-3 pb-1"><div className="truncate font-medium">{empresa}</div><div className="truncate text-xs text-ink-40">{email}</div></div>
          )}
          <div className={cn("flex", inferior ? "flex-row gap-0.5" : colapsado ? "flex-col items-center gap-1" : "flex-row items-center justify-between px-1")}>
            {!inferior && <Boton onClick={alternarAncho} label={colapsado ? "Expandir menú" : "Colapsar menú"} atajo="Ctrl/⌘ B"><Colapsar className="size-[18px]" strokeWidth={1.75} /></Boton>}
            <Boton onClick={alternarModo} label={inferior ? "Barra lateral" : "Barra inferior"} atajo="Ctrl/⌘ J">
              {inferior ? <PanelLeft className="size-[18px]" strokeWidth={1.75} /> : <PanelBottom className="size-[18px]" strokeWidth={1.75} />}
            </Boton>
            <form action={salir} className="contents">
              <motion.button layout="position" transition={MUELLE} type="submit" aria-label="Cerrar sesión" title="Cerrar sesión" whileTap={{ scale: 0.9 }}
                className="grid size-9 flex-none place-items-center rounded-xl text-ink-60 outline-none transition-colors hover:bg-black/[.05] hover:text-ink focus-visible:ring-2 focus-visible:ring-ink/30">
                <LogOut className="size-[18px]" strokeWidth={1.75} />
              </motion.button>
            </form>
          </div>
        </motion.div>
      </motion.nav>
    </div>
  );
}
