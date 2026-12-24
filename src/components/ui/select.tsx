"use client";
import { AnimatePresence, motion } from "motion/react";
import { Check, ChevronDown } from "lucide-react";
import { useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { inputCls } from "./fields";
import { Panel, usePopover } from "./popover";

export type Opcion = readonly [string, string];

type Props = {
  options: readonly Opcion[];
  /** Texto de la opción vacía; null = sin opción vacía. */
  placeholder?: string | null;
  value?: string;
  defaultValue?: string;
  onChange?: (v: string) => void;
  name?: string;
  id?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  right?: boolean;
  "aria-label"?: string;
  "aria-invalid"?: boolean;
};

export function Select({ options, placeholder = "Sin definir", value, defaultValue, onChange, name, id, required, disabled, className, right, ...aria }: Props) {
  const uid = useId();
  const [interno, setInterno] = useState(defaultValue ?? "");
  const actual = value ?? interno;
  const lista = placeholder === null ? options : ([["", placeholder], ...options] as readonly Opcion[]);
  const { anclaRef, pos, abierto, abrir, cerrar } = usePopover(lista.length * 36 + 12);
  const [activo, setActivo] = useState(0);
  const buscar = useRef({ t: "", at: 0 });

  const elegida = lista.find(([v]) => v === actual);
  const idxActual = Math.max(0, lista.findIndex(([v]) => v === actual));
  const mostrarVacio = !elegida || (elegida[0] === "" && placeholder !== null);

  const elegir = (v: string) => { if (value === undefined) setInterno(v); onChange?.(v); cerrar(); anclaRef.current?.focus(); };
  const abrirLista = () => { setActivo(idxActual); abrir(); };

  const onKey = (e: React.KeyboardEvent) => {
    if (disabled) return;
    if (!abierto) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) { e.preventDefault(); abrirLista(); }
      return;
    }
    if (e.key === "ArrowDown") { e.preventDefault(); setActivo((i) => Math.min(lista.length - 1, i + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActivo((i) => Math.max(0, i - 1)); }
    else if (e.key === "Home") { e.preventDefault(); setActivo(0); }
    else if (e.key === "End") { e.preventDefault(); setActivo(lista.length - 1); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); elegir(lista[activo][0]); }
    else if (e.key === "Tab") cerrar();
    else if (e.key.length === 1) {
      const b = buscar.current, ahora = performance.now();
      b.t = ahora - b.at > 700 ? e.key.toLowerCase() : b.t + e.key.toLowerCase(); b.at = ahora;
      const i = lista.findIndex(([, l]) => l.toLowerCase().startsWith(b.t));
      if (i >= 0) setActivo(i);
    }
  };

  return (
    <>
      {name && <input type="hidden" name={name} value={actual} />}
      {/* Campo espejo para que "required" valide y el aviso del navegador aparezca sobre el selector. */}
      {required && <input tabIndex={-1} aria-hidden required value={actual} onChange={() => {}} className="pointer-events-none absolute h-0 w-0 opacity-0" />}
      <button ref={(el) => { anclaRef.current = el; }} id={id} type="button" role="combobox" aria-expanded={abierto} aria-haspopup="listbox" aria-controls={abierto ? uid : undefined} disabled={disabled} {...aria}
        onClick={() => (abierto ? cerrar() : abrirLista())} onKeyDown={onKey}
        className={cn(inputCls, "flex items-center gap-2 text-left transition-[box-shadow,border-color] hover:border-ink-40/60 focus-visible:ring-2 focus-visible:ring-[#c2410c]/30 disabled:cursor-not-allowed disabled:opacity-60", abierto && "border-[#c2410c]/60 ring-2 ring-[#c2410c]/15", right && "text-right", className)}>
        <span className={cn("min-w-0 flex-1 truncate", mostrarVacio && "text-ink-40", right && "text-right")}>{elegida ? elegida[1] : (placeholder ?? "")}</span>
        <motion.span aria-hidden animate={{ rotate: abierto ? 180 : 0 }} transition={{ type: "spring", stiffness: 400, damping: 24 }} className="flex-none text-ink-40"><ChevronDown className="size-4" /></motion.span>
      </button>
      <AnimatePresence>
        {abierto && pos && (
          <Panel pos={pos} id={uid} role="listbox" minWidth={150} className="max-h-[288px] overflow-y-auto">
            {lista.map(([v, l], i) => {
              const sel = v === actual;
              return (
                <motion.div key={v || "__vacio"} role="option" aria-selected={sel}
                  initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: Math.min(i, 10) * 0.018, duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                  onMouseEnter={() => setActivo(i)} onClick={() => elegir(v)}
                  className={cn("relative flex h-9 cursor-pointer items-center gap-2 rounded-lg px-2.5 text-sm", sel ? "font-medium text-ink" : "text-ink-60", v === "" && "text-ink-40")}>
                  {activo === i && <motion.span layoutId={`${uid}-hover`} transition={{ type: "spring", stiffness: 500, damping: 36 }} className="absolute inset-0 rounded-lg bg-[#c2410c]/[.08]" />}
                  <span className="relative flex-1 truncate">{l}</span>
                  <span className="relative grid size-4 flex-none place-items-center text-[#c2410c]">
                    <AnimatePresence initial={false}>{sel && <motion.span key="c" initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }} transition={{ type: "spring", stiffness: 600, damping: 20 }}><Check className="size-4" strokeWidth={2.4} /></motion.span>}</AnimatePresence>
                  </span>
                </motion.div>
              );
            })}
          </Panel>
        )}
      </AnimatePresence>
    </>
  );
}
