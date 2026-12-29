"use client";
import { motion } from "motion/react";
import { Check } from "lucide-react";
import { useState, useTransition } from "react";
import { resolverReclamo } from "@/app/(app)/control/actions";
import { DatePicker } from "@/components/ui/date-picker";
import { inputCls } from "@/components/ui/fields";
import { InputPesos, numeroAPesos, pesosANumero } from "@/components/ui/input-pesos";
import { btnGhost, btnPrimary } from "@/components/ui/page";
import { hoyAR } from "@/lib/fechas";
import { formatNum } from "@/lib/format";
import { formatPesos } from "@/lib/pesos";
import { cn } from "@/lib/utils";

export type Resultado = "repuesto" | "reintegrado" | "perdida";
const MEDIOS = ["Transferencia", "Efectivo", "Cheque", "Descuento en otra compra"];
const chip = "h-8 rounded-full border border-line bg-white px-3 text-xs font-medium text-ink-60 transition-colors hover:border-ink-40 aria-pressed:border-[#1c1917] aria-pressed:bg-[#1c1917] aria-pressed:text-white";

function Opciones<T extends string>({ titulo, valor, onChange, opciones }: { titulo: string; valor: T | null; onChange: (v: T) => void; opciones: [T, string][] }) {
  return (
    <fieldset className="space-y-1">
      <legend className="text-sm font-medium">{titulo}</legend>
      <div className="flex flex-wrap gap-1.5">{opciones.map(([v, l]) => <button key={v} type="button" aria-pressed={valor === v} onClick={() => onChange(v)} className={chip}>{l}</button>)}</div>
    </fieldset>
  );
}

/** Cómo se cierra un reclamo: la plata, el producto y el envío de la devolución. */
export function Cierre({ id, resultado, unidades, producto, importe, onCancel, onDone }: { id: string; resultado: Resultado; unidades: number; producto: string; importe: number; onCancel: () => void; onDone: () => void }) {
  const [destino, setDestino] = useState<"fallado" | "devuelto" | null>(null);
  const [paga, setPaga] = useState<"proveedor" | "yo" | null>(null);
  const [monto, setMonto] = useState(numeroAPesos(importe));
  const [fecha, setFecha] = useState(hoyAR);
  const [medio, setMedio] = useState<string | null>(null);
  const [envio, setEnvio] = useState("");
  const [llegaron, setLlegaron] = useState(String(unidades).replace(".", ","));
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const plata = resultado === "reintegrado", devuelvo = destino === "devuelto" && resultado !== "perdida";
  const n = pesosANumero(monto), costoEnvio = paga === "yo" ? pesosANumero(envio) : 0;
  const repuesto = resultado === "repuesto";
  const q = repuesto ? Number(llegaron.replace(",", ".")) : unidades;
  const listo = q > 0 && q <= unidades && !!destino && (!plata || (n > 0 && !!medio)) && (!devuelvo || paga === "proveedor" || (paga === "yo" && costoEnvio > 0));
  const perdido = (resultado === "perdida" ? importe : plata && n >= 0 ? Math.max(0, importe - n) : 0) + (devuelvo && costoEnvio > 0 ? costoEnvio : 0);
  const num = (v: number) => formatNum(v, v % 1 ? 2 : 0);
  const cant = num(q > 0 && q <= unidades ? q : unidades);
  const guardar = (e: React.FormEvent) => {
    e.preventDefault();
    if (!listo || !destino) return;
    start(async () => {
      setError(null);
      const r = await resolverReclamo(id, resultado, "", { destino, monto: plata ? n : null, fecha: plata ? fecha : null, medio: medio ?? "", envio: devuelvo ? costoEnvio : 0, cantidad: repuesto ? q : undefined });
      if (!r.ok) setError(r.error); else onDone();
    });
  };
  return (
    <motion.form initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3 }} className="overflow-hidden" onSubmit={guardar}>
      <div className="mt-3 space-y-3 border-t border-[#c0392b]/20 px-1 pt-3">
        {plata && <>
          <div className="flex flex-wrap gap-3">
            <label className="w-44 text-sm font-medium">¿Cuánto te devolvieron?<InputPesos aria-label="Monto devuelto" value={monto} onChange={setMonto} className="mt-1 h-9" /></label>
            <div className="w-44 text-sm font-medium">¿Qué día?<DatePicker aria-label="Día de la devolución" value={fecha} onChange={(v) => setFecha(v || hoyAR())} max={hoyAR()} className="mt-1 h-9 font-normal" /></div>
          </div>
          <Opciones titulo="¿Cómo?" valor={medio} onChange={setMedio} opciones={MEDIOS.map((m) => [m, m])} />
        </>}
        {repuesto && <div className="space-y-1">
          <label className="block w-44 text-sm font-medium">¿Cuántas llegaron bien?<input inputMode="decimal" value={llegaron} onChange={(e) => setLlegaron(e.target.value)} className={inputCls + " mt-1 h-9"} /></label>
          <p className="text-xs text-ink-60">{q > unidades ? `En reclamo hay ${num(unidades)}.` : q > 0 && q < unidades ? `Entran ${num(q)} al stock y ${num(unidades - q)} siguen en reclamo.` : "Entran al stock."}</p>
        </div>}
        <Opciones titulo={`¿Qué pasó con ${cant} × ${producto}?`} valor={destino} onChange={setDestino}
          opciones={[["fallado", "Me lo quedo (stock fallado)"], ["devuelto", resultado === "perdida" ? "No lo tengo" : "Se lo devuelvo"]]} />
        {devuelvo && <>
          <Opciones titulo="¿Quién paga el envío de la devolución?" valor={paga} onChange={setPaga} opciones={[["proveedor", "El proveedor"], ["yo", "Lo pago yo"]]} />
          {paga === "yo" && <label className="block w-44 text-sm font-medium">Costo del envío<InputPesos aria-label="Costo del envío de devolución" value={envio} onChange={setEnvio} className="mt-1 h-9" /></label>}
        </>}
        <p role="status" className={cn("text-sm font-semibold", perdido > 0 ? "text-[#c0392b]" : "text-[#15803d]")}>
          {perdido > 0 ? `Queda como pérdida: ${formatPesos(perdido)}` : "Sin pérdida."}
        </p>
        {error && <p role="alert" className="text-xs text-[#c0392b]">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCancel} className={btnGhost}>Cancelar</button>
          <button type="submit" disabled={!listo || pending} className={btnPrimary + (resultado === "perdida" ? " bg-[#c0392b]" : "") + " disabled:opacity-50"}><Check className="size-4" /> {pending ? "Guardando…" : repuesto && q > 0 && q < unidades ? "Cargar lo repuesto" : "Cerrar reclamo"}</button>
        </div>
        <p className="text-xs text-ink-40">No se puede deshacer.</p>
      </div>
    </motion.form>
  );
}
