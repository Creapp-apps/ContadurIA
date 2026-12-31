"use client";
import { AnimatePresence, motion } from "motion/react";
import { Check, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Select } from "@/components/ui/select";
import { BASES, CONTADO, CUENTA_CORRIENTE, leerVencimientos, MEDIOS, normalizarCondicion, totalDe } from "@/lib/vencimientos";
import { cn } from "@/lib/utils";

type Fila = { id: string; porcentaje: string; dias: string; desde: string };
const celda = "h-10 w-full min-w-0 rounded-lg border border-line bg-white px-2 text-center tabular-nums outline-none focus:ring-2 focus:ring-ink/20";
const numero = (s: string) => Number(s.replace(",", "."));
const conActual = (lista: readonly string[], actual: string) => [...lista.map((o) => [o, o] as const), ...(actual && !lista.includes(actual) ? [[actual, `${actual} (cargado antes)`] as const] : [])];

export function CondicionesPago({ condicion, plazo, medio, guardados, etiquetaCondicion, etiquetaMedio, error, conCondicion, conMedio }: {
  condicion?: string | null; plazo?: number | null; medio?: string | null; guardados: unknown; etiquetaCondicion: string; etiquetaMedio: string; error?: string; conCondicion: boolean; conMedio: boolean;
}) {
  const [elegida, setElegida] = useState(() => normalizarCondicion(condicion));
  const [filas, setFilas] = useState<Fila[]>(() => {
    const v = leerVencimientos(guardados);
    const base = v.length ? v : [{ porcentaje: 100, dias: plazo ?? 30, desde: BASES[0] }];
    return base.map((x, i) => ({ id: String(i), porcentaje: String(x.porcentaje), dias: String(x.dias), desde: x.desde }));
  });
  const editar = (id: string, c: Partial<Fila>) => setFilas((f) => f.map((x) => (x.id === id ? { ...x, ...c } : x)));
  const total = totalDe(filas.map((f) => ({ porcentaje: numero(f.porcentaje) || 0 })));
  const agregar = () => setFilas((f) => [...f, { id: crypto.randomUUID(), porcentaje: total < 100 ? String(Math.round((100 - total) * 100) / 100) : "", dias: "", desde: BASES[0] }]);
  const cuenta = elegida === CUENTA_CORRIENTE;

  return (
    <div className="space-y-3 sm:col-span-2">
      {conCondicion && (
        <div>
          <label htmlFor="condicion_pago" className="mb-1 block text-xs text-ink-60">{etiquetaCondicion === "Condición de pago" ? "Condición habitual de pago" : etiquetaCondicion}</label>
          <Select id="condicion_pago" name="condicion_pago" value={elegida} onChange={setElegida} options={conActual([CONTADO, CUENTA_CORRIENTE], elegida)} />
          {elegida === CONTADO && <p className="mt-1 text-xs text-ink-60">Se paga el 100 % al contado.</p>}
        </div>
      )}
      <input type="hidden" name="vencimientos" value={cuenta ? JSON.stringify(filas.map((f) => ({ porcentaje: numero(f.porcentaje), dias: f.dias.trim() === "" ? "" : Number(f.dias), desde: f.desde }))) : ""} />
      <AnimatePresence initial={false}>
        {cuenta && conCondicion && (
          <motion.div key="venc" id="vencimientos" tabIndex={-1} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ type: "spring", stiffness: 300, damping: 30 }} className="overflow-hidden outline-none">
            <div className={cn("space-y-2 rounded-xl bg-white/70 p-2", error && "ring-2 ring-[#c0392b]/40")}>
              <p className="text-sm font-semibold">Distribución de vencimientos</p>
              <div className="grid grid-cols-[1fr_1fr_1.8fr_32px] gap-2 text-xs text-ink-60"><span>Porcentaje (%)</span><span>Plazo (días)</span><span>Plazo contado desde</span><span /></div>
              <AnimatePresence initial={false}>
                {filas.map((f, i) => (
                  <motion.div key={f.id} layout initial={{ opacity: 0, x: -30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 60 }} transition={{ type: "spring", stiffness: 420, damping: 24 }} className="grid grid-cols-[1fr_1fr_1.8fr_32px] items-center gap-2">
                    <input aria-label={`Porcentaje del vencimiento ${i + 1}`} inputMode="decimal" value={f.porcentaje} onChange={(e) => editar(f.id, { porcentaje: e.target.value.replace(/[^\d,.]/g, "").slice(0, 6) })} className={celda} />
                    <input aria-label={`Plazo del vencimiento ${i + 1}`} inputMode="numeric" value={f.dias} onChange={(e) => editar(f.id, { dias: e.target.value.replace(/\D/g, "").slice(0, 4) })} className={celda} />
                    <Select aria-label={`Desde cuándo se cuenta el vencimiento ${i + 1}`} value={f.desde} onChange={(v) => editar(f.id, { desde: v })} options={BASES.map((b) => [b, b] as const)} placeholder={null} className="min-w-0" />
                    <button type="button" aria-label={`Quitar vencimiento ${i + 1}`} disabled={filas.length === 1} onClick={() => setFilas((x) => x.filter((y) => y.id !== f.id))} className="grid size-8 place-items-center rounded-lg text-ink-60 hover:bg-snow-red disabled:opacity-30"><Trash2 className="size-4" /></button>
                  </motion.div>
                ))}
              </AnimatePresence>
              <button type="button" onClick={agregar} className="flex h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-line bg-white text-sm transition-transform hover:-translate-y-px active:scale-[.98]"><Plus className="size-4" /> Agregar vencimiento</button>
              <motion.p key={total} initial={{ scale: 1.25 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 14 }} role="status"
                className={cn("flex items-center justify-center gap-1 text-sm font-semibold tabular-nums", total === 100 ? "text-[#166534]" : "text-[#c0392b]")}>
                {total === 100 && <Check className="size-4" />}Total distribuido: {total.toLocaleString("es-AR")}%
              </motion.p>
              {error && <p role="alert" className="rounded-md bg-[#c0392b]/10 px-2 py-1.5 text-xs font-medium text-[#c0392b]">{error}</p>}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {conMedio && (
        <div>
          <label htmlFor="medio_pago" className="mb-1 block text-xs text-ink-60">{etiquetaMedio === "Medio de pago" ? "Medio habitual de pago" : etiquetaMedio}</label>
          <Select id="medio_pago" name="medio_pago" defaultValue={medio ?? ""} options={conActual(MEDIOS, medio ?? "")} />
        </div>
      )}
    </div>
  );
}
