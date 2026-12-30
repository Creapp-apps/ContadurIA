"use client";
import { motion } from "motion/react";
import { Check, TriangleAlert } from "lucide-react";
import { useState, useTransition } from "react";
import { resolverReclamo } from "@/app/(app)/control/actions";
import { lanzar } from "@/components/shell/proyectil";
import { DatePicker } from "@/components/ui/date-picker";
import { inputCls } from "@/components/ui/fields";
import { InputPesos, numeroAPesos, pesosANumero } from "@/components/ui/input-pesos";
import { btnGhost, btnPrimary } from "@/components/ui/page";
import { faltaCierre, type CampoCierre } from "@/lib/faltantes";
import { hoyAR } from "@/lib/fechas";
import { formatNum } from "@/lib/format";
import { formatPesos } from "@/lib/pesos";
import { cn } from "@/lib/utils";

export type Resultado = "repuesto" | "reintegrado" | "perdida";
const MEDIOS = ["Transferencia", "Efectivo", "Cheque", "Descuento en otra compra"];
const chip = "h-8 rounded-full border border-line bg-white px-3 text-xs font-medium text-ink-60 transition-colors hover:border-ink-40 aria-pressed:border-[#1c1917] aria-pressed:bg-[#1c1917] aria-pressed:text-white";

const MARCA = "bg-[#c0392b]/[.07] p-2 ring-2 ring-[#c0392b]";

function Opciones<T extends string>({ titulo, valor, onChange, opciones, falta }: { falta?: boolean; titulo: string; valor: T | null; onChange: (v: T) => void; opciones: [T, string][] }) {
  return (
    <fieldset className={cn("space-y-1 rounded-lg", falta && MARCA)}>
      <legend className="text-sm font-medium">{titulo}</legend>
      <div className="flex flex-wrap gap-1.5">{opciones.map(([v, l]) => <button key={v} type="button" aria-pressed={valor === v} onClick={() => onChange(v)} className={chip}>{l}</button>)}</div>
    </fieldset>
  );
}

/** Cómo se cierra un reclamo: la plata, el producto y el envío de la devolución. */
export function Cierre({ id, resultado, unidades, producto, importe, flete = 0, onCancel, onDone }: { id: string; resultado: Resultado; unidades: number; producto: string; importe: number; flete?: number; onCancel: () => void; onDone: () => void }) {
  const [destino, setDestino] = useState<"fallado" | "devuelto" | null>(null);
  const [paga, setPaga] = useState<"proveedor" | "yo" | null>(null);
  const [monto, setMonto] = useState(numeroAPesos(importe));
  const [fecha, setFecha] = useState(hoyAR);
  const [medio, setMedio] = useState<string | null>(null);
  const [envio, setEnvio] = useState("");
  const [llegaron, setLlegaron] = useState(String(unidades).replace(".", ","));
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [intentos, setIntentos] = useState(0);
  const plata = resultado === "reintegrado", devuelvo = destino === "devuelto" && resultado !== "perdida";
  const n = pesosANumero(monto), costoEnvio = paga === "yo" ? pesosANumero(envio) : 0;
  const repuesto = resultado === "repuesto";
  const q = repuesto ? Number(llegaron.replace(",", ".")) : unidades;
  const faltan = faltaCierre({ repuesto, plata, devuelvo, cantidad: q, unidades, destino, paga, monto: n, medio, envio: costoEnvio });
  const listo = faltan.length === 0;
  // Recién tras intentar cerrar se marcan en rojo los campos; el aviso de abajo está siempre.
  const marca = (c: CampoCierre) => intentos > 0 && faltan.some((f) => f.campo === c);
  const perdido = (resultado === "perdida" ? importe + flete : plata && n >= 0 ? Math.max(0, importe - n) : 0) + (devuelvo && costoEnvio > 0 ? costoEnvio : 0);
  const num = (v: number) => formatNum(v, v % 1 ? 2 : 0);
  const cant = num(q > 0 && q <= unidades ? q : unidades);
  const guardar = (e: React.FormEvent) => {
    e.preventDefault();
    if (pending) return;
    if (!listo || !destino) { setIntentos((i) => i + 1); return; }
    const tarjeta = (e.currentTarget as HTMLElement).closest("article");
    start(async () => {
      setError(null);
      const r = await resolverReclamo(id, resultado, "", { destino, monto: plata ? n : null, fecha: plata ? fecha : null, medio: medio ?? "", envio: devuelvo ? costoEnvio : 0, cantidad: repuesto ? q : undefined });
      if (!r.ok) { setError(r.error); return; }
      // Lo repuesto vuelve al circuito: se comprime y sale disparado a Control de calidad.
      if (repuesto && tarjeta) {
        tarjeta.dataset.itemPedido = `${cant} × ${producto} a control de calidad`;
        await lanzar("/control", [tarjeta]);
        tarjeta.getAnimations().forEach((a) => a.cancel());
      }
      onDone();
    });
  };
  return (
    <motion.form initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3 }} className="overflow-hidden" onSubmit={guardar}>
      <div className="mt-3 space-y-3 border-t border-[#c0392b]/20 px-1 pt-3">
        {plata && <>
          <div className="flex flex-wrap gap-3">
            <label className={cn("w-44 rounded-lg text-sm font-medium", marca("monto") && MARCA)}>¿Cuánto te devolvieron?<InputPesos aria-label="Monto devuelto" value={monto} onChange={setMonto} className="mt-1 h-9" /></label>
            <div className="w-44 text-sm font-medium">¿Qué día?<DatePicker aria-label="Día de la devolución" value={fecha} onChange={(v) => setFecha(v || hoyAR())} max={hoyAR()} className="mt-1 h-9 font-normal" /></div>
          </div>
          <Opciones falta={marca("medio")} titulo="¿Cómo?" valor={medio} onChange={setMedio} opciones={MEDIOS.map((m) => [m, m])} />
        </>}
        {repuesto && <div className="space-y-1">
          <label className={cn("block w-44 rounded-lg text-sm font-medium", marca("cantidad") && MARCA)}>¿Cuántas llegaron bien?<input inputMode="decimal" value={llegaron} onChange={(e) => setLlegaron(e.target.value)} className={inputCls + " mt-1 h-9"} /></label>
          <p className="text-xs text-ink-60">{q > unidades ? `En reclamo hay ${num(unidades)}.` : q > 0 && q < unidades ? `Van ${num(q)} a control de calidad y ${num(unidades - q)} siguen en reclamo.` : "Van a control de calidad antes de entrar al stock."}</p>
        </div>}
        <Opciones falta={marca("destino")} titulo={`¿Qué pasó con ${cant} × ${producto}?`} valor={destino} onChange={setDestino}
          opciones={[["fallado", "Me lo quedo (stock fallado)"], ["devuelto", resultado === "perdida" ? "No lo tengo" : "Se lo devuelvo"]]} />
        {devuelvo && <>
          <Opciones falta={marca("paga")} titulo="¿Quién paga el envío de la devolución?" valor={paga} onChange={setPaga} opciones={[["proveedor", "El proveedor"], ["yo", "Lo pago yo"]]} />
          {paga === "yo" && <label className={cn("block w-44 rounded-lg text-sm font-medium", marca("envio") && MARCA)}>Costo del envío<InputPesos aria-label="Costo del envío de devolución" value={envio} onChange={setEnvio} className="mt-1 h-9" /></label>}
        </>}
        <p role="status" className={cn("text-sm font-semibold", perdido > 0 ? "text-[#c0392b]" : "text-[#15803d]")}>
          {perdido > 0 ? `Queda como pérdida: ${formatPesos(perdido)}${resultado === "perdida" && flete > 0 ? ` (incluye ${formatPesos(flete)} de flete)` : ""}` : "Sin pérdida."}
        </p>
        {error && <p role="alert" className="text-xs text-[#c0392b]">{error}</p>}
        {!listo && (
          // La clave reinicia el sacudón en cada intento.
          <motion.div key={intentos} role="alert" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0, x: intentos ? [0, -8, 8, -5, 5, 0] : 0 }} className="flex items-start gap-2 rounded-lg border border-[#d97706] bg-[#fef3c7] px-3 py-2 text-sm text-[#92400e]">
            <TriangleAlert className="mt-0.5 size-4 flex-none" />
            <div><b>Para cerrar el reclamo falta:</b><ul className="list-disc pl-5">{faltan.map((f) => <li key={f.campo}>{f.texto}</li>)}</ul></div>
          </motion.div>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCancel} className={btnGhost}>Cancelar</button>
          <button type="submit" disabled={pending} aria-disabled={!listo} className={btnPrimary + (resultado === "perdida" ? " bg-[#c0392b]" : "") + " disabled:opacity-50 aria-disabled:opacity-50"}><Check className="size-4" /> {pending ? "Guardando…" : repuesto && q > 0 && q < unidades ? "Enviar a control" : repuesto ? "Enviar a control" : "Cerrar reclamo"}</button>
        </div>
        <p className="text-xs text-ink-40">{repuesto ? "El reclamo se cierra cuando lo repuesto pase el control." : "No se puede deshacer."}</p>
      </div>
    </motion.form>
  );
}
