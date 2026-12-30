"use client";
import { AnimatePresence, motion } from "motion/react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { confirmar } from "@/lib/confirmar";
import { inputCls } from "./fields";
import { Panel, usePopover } from "./popover";

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const DIAS = ["L", "M", "M", "J", "V", "S", "D"];
const p2 = (n: number) => String(n).padStart(2, "0");
const iso = (y: number, m: number, d: number) => `${y}-${p2(m + 1)}-${p2(d)}`;
const mostrar = (v: string) => { const [y, m, d] = v.split("-"); return y && m && d ? `${d}/${m}/${y}` : ""; };

type Props = { value?: string; defaultValue?: string; onChange?: (v: string) => void; name?: string; id?: string; required?: boolean; disabled?: boolean; className?: string; placeholder?: string; "aria-label"?: string; min?: string; max?: string; avisoMin?: string; /** Antes del mínimo directamente no se puede. */ minEstricto?: boolean };

export function DatePicker({ value, defaultValue, onChange, name, id, required, disabled, className, placeholder = "dd/mm/aaaa", min, max, avisoMin, minEstricto, ...aria }: Props) {
  const fuera = (v: string) => (!!min && v < min) || (!!max && v > max);
  const [interno, setInterno] = useState(defaultValue ?? "");
  const actual = value ?? interno;
  const { anclaRef, pos, abierto, abrir, cerrar } = usePopover(380);
  const [vista, setVista] = useState({ y: 2026, m: 0 });
  const [dir, setDir] = useState(1);
  const [hoy, setHoy] = useState("");

  // Antes del mínimo se puede, pero avisando. A futuro no.
  const rechazar = async (v: string) => {
    cerrar();
    if (max && v > max) { await confirmar({ titulo: "Fecha no permitida", mensaje: "No se puede cargar una fecha futura.", peligro: true, soloAviso: true, bloqueante: true, confirmar: "Entendido" }); return; }
    if (minEstricto) { await confirmar({ titulo: "Fecha no permitida", mensaje: `${avisoMin ?? "Es anterior a lo permitido"} (${mostrar(min!)}).`, peligro: true, soloAviso: true, bloqueante: true, confirmar: "Entendido" }); return; }
    if (await confirmar({ titulo: "Fecha fuera de lo normal", mensaje: `${avisoMin ?? "Es anterior a lo esperado"} (${mostrar(min!)}). Si la usás, vas a tener que justificarlo.`, peligro: true, bloqueante: true, confirmar: "Usar igual" })) fijar(v);
  };
  const fijar = (v: string) => { if (value === undefined) setInterno(v); onChange?.(v); cerrar(); anclaRef.current?.focus(); };
  const abrirCal = () => {
    const n = new Date(), h = iso(n.getFullYear(), n.getMonth(), n.getDate());
    const [y, m] = (actual || h).split("-").map(Number);
    setHoy(h); setDir(1); setVista({ y, m: m - 1 }); abrir();
  };
  const mover = (d: number) => {
    setDir(d);
    setVista(({ y, m }) => { const t = y * 12 + m + d; return { y: Math.floor(t / 12), m: ((t % 12) + 12) % 12 }; });
  };

  // 6 semanas completas, empezando en lunes, con los días de los meses vecinos atenuados.
  const primero = (new Date(vista.y, vista.m, 1).getDay() + 6) % 7;
  const celdas = Array.from({ length: 42 }, (_, i) => { const f = new Date(vista.y, vista.m, 1 - primero + i); return { f, v: iso(f.getFullYear(), f.getMonth(), f.getDate()), otro: f.getMonth() !== vista.m }; });

  return (
    <>
      {name && <input type="hidden" name={name} value={actual} />}
      {required && <input tabIndex={-1} aria-hidden required value={actual} onChange={() => {}} className="pointer-events-none absolute h-0 w-0 opacity-0" />}
      <button ref={(el) => { anclaRef.current = el; }} id={id} type="button" disabled={disabled} aria-haspopup="dialog" aria-expanded={abierto} {...aria}
        onClick={() => (abierto ? cerrar() : abrirCal())}
        className={cn(inputCls, "flex items-center gap-2 text-left transition-[box-shadow,border-color] hover:border-ink-40/60 focus-visible:ring-2 focus-visible:ring-[#c2410c]/30 disabled:opacity-60", abierto && "border-[#c2410c]/60 ring-2 ring-[#c2410c]/15", className)}>
        <span className={cn("flex-1 tabular-nums", !actual && "text-ink-40")}>{actual ? mostrar(actual) : placeholder}</span>
        <CalendarDays className="size-4 flex-none text-ink-40" />
      </button>
      <AnimatePresence>
        {abierto && pos && (
          <Panel pos={pos} role="dialog" aria-label="Elegir fecha" minWidth={290} className="w-[290px] p-3">
            <div className="mb-2 flex items-center">
              <button type="button" aria-label="Mes anterior" onClick={() => mover(-1)} className="grid size-8 place-items-center rounded-lg text-ink-60 transition-colors hover:bg-[#c2410c]/10 hover:text-[#c2410c] active:scale-90"><ChevronLeft className="size-4" /></button>
              <div className="relative h-6 flex-1 overflow-hidden text-center font-semibold">
                <AnimatePresence mode="popLayout" initial={false} custom={dir}>
                  <motion.span key={`${vista.y}-${vista.m}`} custom={dir} initial={{ opacity: 0, x: dir * 26 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: dir * -26 }} transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }} className="absolute inset-0">{MESES[vista.m][0].toUpperCase() + MESES[vista.m].slice(1)} de {vista.y}</motion.span>
                </AnimatePresence>
              </div>
              <button type="button" aria-label="Mes siguiente" onClick={() => mover(1)} className="grid size-8 place-items-center rounded-lg text-ink-60 transition-colors hover:bg-[#c2410c]/10 hover:text-[#c2410c] active:scale-90"><ChevronRight className="size-4" /></button>
            </div>
            <div className="grid grid-cols-7 text-center text-xs text-ink-40">{DIAS.map((d, i) => <span key={i} className="grid h-8 place-items-center">{d}</span>)}</div>
            <AnimatePresence mode="popLayout" initial={false} custom={dir}>
              <motion.div key={`${vista.y}-${vista.m}`} initial={{ opacity: 0, x: dir * 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: dir * -30 }} transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }} className="grid grid-cols-7 gap-y-0.5 text-center">
                {celdas.map(({ f, v, otro }) => {
                  const sel = v === actual, esHoy = v === hoy;
                  return (
                    <button key={v} type="button" aria-disabled={fuera(v)} onClick={() => (fuera(v) ? void rechazar(v) : fijar(v))} aria-label={f.toLocaleDateString("es-AR", { dateStyle: "long" })} aria-pressed={sel}
                      className={cn("mx-auto grid size-9 place-items-center rounded-lg text-sm tabular-nums transition-all duration-150 hover:scale-110 hover:bg-[#c2410c]/10 hover:text-[#c2410c] active:scale-95",
                        otro ? "text-ink-40/70" : "text-ink", esHoy && !sel && "font-semibold text-[#c2410c] ring-1 ring-inset ring-[#c2410c]/40",
                        fuera(v) && "opacity-35",
                        sel && "bg-ink font-semibold text-white shadow-[0_4px_12px_rgba(28,25,23,.3)] hover:bg-ink hover:text-white")}>
                      {f.getDate()}
                    </button>
                  );
                })}
              </motion.div>
            </AnimatePresence>
            <div className="mt-2 flex items-center justify-between border-t border-line pt-2 text-sm">
              <button type="button" onClick={() => fijar("")} className="rounded-lg px-2 py-1 text-ink-60 transition-colors hover:bg-black/[.05] hover:text-ink">Borrar</button>
              <button type="button" disabled={fuera(hoy)} onClick={() => fijar(hoy)} className="disabled:opacity-30 rounded-lg px-2 py-1 font-medium text-[#c2410c] transition-colors hover:bg-[#c2410c]/10">Hoy</button>
            </div>
          </Panel>
        )}
      </AnimatePresence>
    </>
  );
}
