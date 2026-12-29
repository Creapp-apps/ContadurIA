"use client";
import { AnimatePresence, motion } from "motion/react";
import { Trash2 } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { borrarSalida, pasarALiquidacion, salidaFallado } from "@/app/(app)/stock/actions";
import { DatePicker } from "@/components/ui/date-picker";
import { inputCls } from "@/components/ui/fields";
import { InputPesos, pesosANumero } from "@/components/ui/input-pesos";
import { btnGhost, btnPrimary } from "@/components/ui/page";
import { confirmar } from "@/lib/confirmar";
import { hoyAR } from "@/lib/fechas";
import { formatNum } from "@/lib/format";
import { formatPesos } from "@/lib/pesos";
import { cn } from "@/lib/utils";

export type Salida = { id: string; tipo: string; cantidad: number; monto: number; fecha: string; nota: string | null };
export type Fallado = { id: string; clave: string; producto: string; color: string | null; numero: number; pedidoId: string; proveedor: string; motivo: string | null; unidades: number; quedan: number; enReclamo: boolean; perdido: number; salidas: Salida[] };
const NOMBRE: Record<string, string> = { vendido: "Vendido", regalado: "Regalado", descartado: "Tirado", liquidacion: "Pasó a liquidación" };

const cant = (n: number) => formatNum(n, n % 1 ? 2 : 0);
const fecha = (f: string) => f.split("-").reverse().join("/");
const SALIDAS = [["vendido", "Lo vendí"], ["regalado", "Lo regalé"], ["descartado", "Lo tiré"], ["liquidacion", "Pasar a liquidación"]] as const;
const chip = "h-8 rounded-full border border-line bg-white px-3 text-xs font-medium text-ink-60 transition-colors hover:border-ink-40 aria-pressed:border-[#1c1917] aria-pressed:bg-[#1c1917] aria-pressed:text-white";

/** Lo que hay en casa pero no se puede vender como bueno. No toca el stock ni los canales de venta. */
export function NoVendible({ items, ventasLiquidacion, puedeEscribir }: { items: Fallado[]; ventasLiquidacion: number; puedeEscribir: boolean }) {
  const perdido = items.reduce((s, f) => s + f.perdido, 0);
  const recuperado = ventasLiquidacion + items.reduce((s, f) => s + f.salidas.reduce((t, x) => t + x.monto, 0), 0);
  const grupos = [["En reclamo", items.filter((f) => f.enReclamo)], ["Stock fallado", items.filter((f) => !f.enReclamo && f.quedan > 0)], ["Ya salieron", items.filter((f) => !f.enReclamo && f.quedan <= 0 && f.salidas.length > 0)]] as const;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-x-6 gap-y-1 rounded-xl bg-wash px-4 py-3 text-sm">
        <p>Perdido en reclamos: <b className="tabular-nums text-[#c0392b]">{formatPesos(perdido)}</b></p>
        <p>Recuperado (fallados y liquidación): <b className="tabular-nums text-[#15803d]">{formatPesos(recuperado)}</b></p>
      </div>
      {grupos.every(([, l]) => l.length === 0) && <p className="rounded-card bg-wash p-8 text-center text-ink-40">No hay productos fallados ni en reclamo.</p>}
      {grupos.map(([titulo, lista]) => lista.length > 0 && (
        <section key={titulo} aria-label={titulo} className="space-y-2">
          <h2 className="font-semibold">{titulo} <span className="rounded-full bg-wash px-2 text-xs tabular-nums">{lista.length}</span></h2>
          <AnimatePresence initial={false}>{lista.map((f) => <Fila key={f.clave} f={f} puedeEscribir={puedeEscribir} />)}</AnimatePresence>
        </section>
      ))}
    </div>
  );
}

function Fila({ f, puedeEscribir }: { f: Fallado; puedeEscribir: boolean }) {
  const [abierta, setAbierta] = useState(false);
  const [tipo, setTipo] = useState<(typeof SALIDAS)[number][0]>("vendido");
  const [cuantas, setCuantas] = useState("1");
  const [monto, setMonto] = useState("");
  const [dia, setDia] = useState(hoyAR);
  const [nota, setNota] = useState("");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const n = Number(cuantas.replace(",", ".")), importe = pesosANumero(monto);
  const liq = tipo === "liquidacion";
  const listo = n > 0 && n <= f.quedan && (tipo !== "vendido" || importe > 0) && (!liq || nota.trim().length >= 10);
  const guardar = (e: React.FormEvent) => {
    e.preventDefault();
    if (!listo) return;
    start(async () => {
      setError(null);
      if (liq && !(await confirmar({ titulo: "Vas a modificar el stock", mensaje: `${cant(n)} × ${f.producto} pasan a vendibles en «${f.producto} (2da selección)», aparte del stock sano. Queda en el historial de la orden #${String(f.numero).padStart(5, "0")} con tu nombre y el motivo.`, confirmar: "Dar de alta" }))) return;
      const r = tipo === "liquidacion" ? await pasarALiquidacion(f.id, n, nota, importe) : await salidaFallado(f.id, tipo, n, tipo === "vendido" ? importe : 0, dia, nota);
      if (!r.ok) { setError(r.error); return; }
      setAbierta(false); setMonto(""); setNota(""); setCuantas("1");
    });
  };
  const borrar = async (s: Salida) => {
    if (!(await confirmar({ titulo: "¿Borrar esta salida?", mensaje: s.tipo === "liquidacion" ? "Las unidades salen del stock de liquidación y vuelven a fallado." : "Las unidades vuelven al stock fallado.", confirmar: "Borrar", peligro: true }))) return;
    start(async () => { const r = await borrarSalida(s.id); if (!r.ok) setError(r.error); });
  };
  return (
    <motion.article layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 40 }} className="rounded-xl border border-[#c0392b]/30 bg-white p-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className="grid size-11 flex-none place-items-center rounded-xl bg-snow-red text-lg font-semibold tabular-nums text-[#c0392b]">{cant(f.enReclamo ? f.unidades : f.quedan)}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{f.producto}{f.color && <span className="font-normal text-ink-60"> · {f.color}</span>} <span className="ml-1 rounded-full bg-snow-red px-2 py-0.5 text-[11px] font-semibold text-[#c0392b]">No vendible</span></p>
          {f.motivo && <p className="truncate text-sm">{f.motivo}</p>}
          <p className="text-xs text-ink-40"><Link href={`/pedidos/${f.pedidoId}`} className="underline">Orden #{String(f.numero).padStart(5, "0")}</Link> · {f.proveedor}{f.perdido > 0 && <> · pérdida {formatPesos(f.perdido)}</>}</p>
        </div>
        {f.enReclamo ? <Link href="/reclamos" className={btnGhost + " bg-wash"}>Ver reclamo</Link>
          : puedeEscribir && f.quedan > 0 && <button type="button" aria-expanded={abierta} onClick={() => setAbierta((v) => !v)} className={btnGhost + " bg-wash"}>Dar salida</button>}
      </div>
      <AnimatePresence initial={false}>
        {abierta && f.quedan > 0 && (
          <motion.form initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden" onSubmit={guardar}>
            <div className="mt-3 space-y-3 border-t border-line px-1 pt-3">
              <div role="group" aria-label="Qué hiciste" className="flex flex-wrap gap-1.5">{SALIDAS.map(([v, l]) => <button key={v} type="button" aria-pressed={tipo === v} onClick={() => setTipo(v)} className={chip}>{l}</button>)}</div>
              <div className="flex flex-wrap items-end gap-3">
                <label className="w-24 text-sm font-medium">Cantidad<input inputMode="decimal" value={cuantas} onChange={(e) => setCuantas(e.target.value)} className={cn(inputCls, "mt-1 h-9")} /></label>
                {tipo === "vendido" && <label className="w-40 text-sm font-medium">¿Por cuánto?<InputPesos aria-label="Importe de la venta" value={monto} onChange={setMonto} className="mt-1 h-9" /></label>}
                {liq ? <label className="w-40 text-sm font-medium">Precio de venta<InputPesos aria-label="Precio de liquidación" value={monto} onChange={setMonto} className="mt-1 h-9" /></label> : <>
                  <div className="w-44 text-sm font-medium">¿Qué día?<DatePicker aria-label="Día de la salida" value={dia} onChange={(v) => setDia(v || hoyAR())} max={hoyAR()} className="mt-1 h-9 font-normal" /></div>
                  <label className="min-w-[180px] flex-1 text-sm font-medium">Nota<input maxLength={200} value={nota} onChange={(e) => setNota(e.target.value)} placeholder="A quién, cómo…" className={cn(inputCls, "mt-1 h-9")} /></label>
                </>}
                <button type="submit" disabled={!listo || pending} className={btnPrimary + " h-9 disabled:opacity-50"}>{pending ? "Guardando…" : liq ? "Dar de alta en liquidación" : "Registrar"}</button>
              </div>
              {liq && <div className="rounded-xl border-2 border-[#c0392b]/60 bg-[#c0392b]/[.06] p-3">
                <label className="block text-sm font-semibold text-[#c0392b]">Detalle del motivo (obligatorio)
                  <textarea rows={2} maxLength={400} value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Por qué se vuelve a vender, en qué estado está…" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 text-sm font-normal text-ink outline-none focus:ring-2 focus:ring-[#c0392b]/30" />
                </label>
                <p className="text-xs text-ink-60">Origen: orden #{String(f.numero).padStart(5, "0")} · {f.proveedor}</p>
              </div>}
            </div>
          </motion.form>
        )}
      </AnimatePresence>
      {f.salidas.length > 0 && <ul className="mt-2 space-y-1">
        {f.salidas.map((s) => <li key={s.id} className="flex items-center gap-2 rounded-lg bg-wash px-2 py-1.5 text-xs">
          <span className="min-w-0 flex-1 truncate"><b>{NOMBRE[s.tipo] ?? s.tipo}</b> {cant(s.cantidad)} · {fecha(s.fecha)}{s.nota && ` · ${s.nota}`}</span>
          {s.monto > 0 && <span className="font-semibold tabular-nums text-[#15803d]">{formatPesos(s.monto)}</span>}
          {puedeEscribir && <button type="button" disabled={pending} onClick={() => void borrar(s)} aria-label="Borrar salida" className="grid size-6 place-items-center rounded-md text-ink-40 hover:bg-snow-red hover:text-[#c0392b]"><Trash2 className="size-3.5" /></button>}
        </li>)}
      </ul>}
      {error && <p role="alert" className="mt-2 text-xs text-[#c0392b]">{error}</p>}
    </motion.article>
  );
}
