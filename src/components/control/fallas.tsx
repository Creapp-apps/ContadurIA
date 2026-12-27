"use client";
import { AnimatePresence, motion } from "motion/react";
import { Plus, X } from "lucide-react";
import { inputCls } from "@/components/ui/fields";
import { InputMask } from "@/components/ui/input-mask";
import { btnGhost } from "@/components/ui/page";
import { formatNum } from "@/lib/format";
import { parseNum } from "@/lib/num";

export const SEPARADOR = " · ";
export type Falla = { cuantas: string; que: string };
const cant = (n: number) => formatNum(n, n % 1 ? 2 : 0);
const enTexto = (n: number) => String(n).replace(".", ",");

export const totalFallas = (f: Falla[]) => Math.round(f.reduce((s, x) => s + (parseNum(x.cuantas) || 0), 0) * 1000) / 1000;
export const detalleFallas = (f: Falla[]) => (f.length === 1 ? f[0].que.trim() : f.map((x) => `${cant(parseNum(x.cuantas) || 0)} × ${x.que.trim()}`).join(SEPARADOR));
export const fallasCompletas = (f: Falla[]) => f.every((x) => parseNum(x.cuantas) > 0 && x.que.trim());
/** El camino inverso: del texto guardado a las filas, para poder corregirlo. */
export function leerFallas(motivo: string, total: number): Falla[] {
  const partes = motivo.split(SEPARADOR).map((p) => p.match(/^([\d.,]+) × (.+)$/));
  if (partes.length > 1 && partes.every(Boolean)) return partes.map((m) => ({ cuantas: enTexto(parseNum(m![1].replace(/\./g, ""))), que: m![2] }));
  return [{ cuantas: enTexto(total), que: motivo }];
}

/** Una fila por tipo de falla: cuántas y qué tienen. */
export function FilasFallas({ filas, onChange, tope, fijo }: { filas: Falla[]; onChange: (f: Falla[]) => void; tope: number; fijo?: boolean }) {
  const cambiar = (i: number, campo: keyof Falla, v: string) => onChange(filas.map((x, k) => (k === i ? { ...x, [campo]: v } : x)));
  return (
    <>
      <AnimatePresence initial={false}>
        {filas.map((f, i) => (
          <motion.div key={i} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex flex-wrap items-end gap-2">
            <label className="w-28 text-xs font-medium">¿Cuántas?
              <InputMask mascara="cantidad" value={f.cuantas} placeholder="1" onChange={(e) => cambiar(i, "cuantas", e.target.value)} disabled={fijo} className={inputCls + " mt-1 h-9 text-right tabular-nums"} />
            </label>
            <label className="min-w-[200px] flex-1 text-xs font-medium">¿Qué tienen?
              <input autoFocus maxLength={200} value={f.que} onChange={(e) => cambiar(i, "que", e.target.value)} placeholder={["Ej: vino sin filo", "Ej: vino sin mango", "Ej: vino deformado"][i % 3]} className={inputCls + " mt-1 h-9"} />
            </label>
            {filas.length > 1 && <button type="button" aria-label="Quitar esta falla" onClick={() => onChange(filas.filter((_, k) => k !== i))} className="grid size-9 place-items-center rounded-lg text-ink-40 hover:bg-snow-red hover:text-[#c0392b]"><X className="size-4" /></button>}
          </motion.div>
        ))}
      </AnimatePresence>
      {tope > 1 && totalFallas(filas) < tope && <button type="button" onClick={() => onChange([...filas, { cuantas: "", que: "" }])} className={btnGhost + " h-8 bg-wash text-xs"}><Plus className="size-3.5" /> Agregar otra falla</button>}
    </>
  );
}
