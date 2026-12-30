"use client";
import { AnimatePresence, motion } from "motion/react";
import { Check, ClipboardCheck, FileWarning, ThumbsDown } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { controlarItem } from "@/app/(app)/control/actions";
import { Justificacion, justificado } from "@/components/pedidos/justificacion";
import { foto, lanzar } from "@/components/shell/proyectil";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/ui/date-picker";
import { inputCls } from "@/components/ui/fields";
import { Empty, PageHeader, btnGhost, btnPrimary } from "@/components/ui/page";
import { desdeElPedido, hoyAR } from "@/lib/fechas";
import { formatNum } from "@/lib/format";
import { FilasFallas, detalleFallas, fallasCompletas, totalFallas, type Falla } from "./fallas";
import { cn } from "@/lib/utils";

export type Control = {
  id: string; numero: number; proveedor: string; contacto: string; telefono: string | null;
  producto: string; color: string | null; precio: number; cantidad: number; sinRevisar: boolean;
  rechazadas: number; motivo: string | null; reclamo: string | null; nota: string | null;
  /** Desde cuándo está la mercadería: el stock no puede ser anterior sin justificarlo. */
  desde?: string;
  /** Falladas que el proveedor ya repuso (reposición parcial). */
  repuestas?: number;
  /** Repuestas que llegaron y todavía no pasaron el control. */
  porRevisar?: number; fletePorUnidad?: number;
  /** Esta tarjeta es el control de una reposición, no de la compra original. */
  reposicion?: boolean;
};
export type Empresa = { nombre: string; cuit: string | null; domicilio: string | null; telefono: string | null };
const cant = (n: number) => formatNum(n, n % 1 ? 2 : 0);
const nro = (n: number) => `#${String(n).padStart(5, "0")}`;
const RESORTE = { type: "spring", stiffness: 380, damping: 28 } as const;

export function ControlView({ controles, puedeEscribir }: { controles: Control[]; puedeEscribir: boolean }) {
  const pendientes = controles.filter((c) => c.sinRevisar);
  const abiertos = controles.filter((c) => c.reclamo === "abierto").length;
  const [porMarcar, setPorMarcar] = useState<string[]>([]);
  const lote = pendientes.filter((c) => porMarcar.includes(c.id));
  return (
    <>
      <PageHeader title="Control de calidad" subtitle="Lo que está bien pasa al stock. Lo fallado pasa a Reclamos y no se puede vender." />

      <section aria-label="Por controlar" className="space-y-2">
        <h2 className="flex items-center gap-2 font-semibold"><i className="size-2 rounded-full bg-[#eab308]" />Por controlar <span className="rounded-full bg-wash px-2 text-xs tabular-nums">{pendientes.length}</span></h2>
        {pendientes.length === 0 && (
          <Empty icon={ClipboardCheck} title="Nada para revisar" text="Cuando un pedido recibido y pagado se envíe a control, aparece acá.">
            <Link href="/pipeline" className={btnGhost + " mx-auto bg-wash"}>Ir al Pipeline</Link>
          </Empty>
        )}
        <AnimatePresence initial={false}>
          {lote.length > 0 && <Lote key="lote" lote={lote} onListo={() => setPorMarcar([])} />}
          {pendientes.map((c) => <PorControlar key={c.id} c={c} puedeEscribir={puedeEscribir} marcado={porMarcar.includes(c.id)} onMarcar={(si) => setPorMarcar((m) => (si ? [...m, c.id] : m.filter((x) => x !== c.id)))} />)}
        </AnimatePresence>
      </section>

      {abiertos > 0 && (
        <Link href="/reclamos" className="flex items-center gap-2 rounded-xl border border-[#c0392b]/40 bg-[#c0392b]/[.04] p-3 text-sm font-semibold text-[#c0392b] hover:bg-snow-red">
          <FileWarning className="size-4" /> {abiertos === 1 ? "Hay 1 reclamo abierto" : `Hay ${abiertos} reclamos abiertos`}<span className="ml-auto">Ver reclamos →</span>
        </Link>
      )}
    </>
  );
}

/** Qué día quedó en stock. Antes de que llegara se puede, pero hay que justificarlo. */
function FechaStock({ desde, fecha, onFecha, nota, onNota }: { desde: string; fecha: string; onFecha: (v: string) => void; nota: string; onNota: (v: string) => void }) {
  return (
    <div className="w-full space-y-2">
      <div className="w-52 text-sm font-medium">¿Qué día quedó en stock?
        <DatePicker aria-label="Día en que quedó en stock" value={fecha} onChange={(v) => onFecha(v || hoyAR())} min={desdeElPedido(desde)} max={hoyAR()} avisoMin="Es anterior a la llegada de la mercadería" className="mt-1 h-9 font-normal" />
      </div>
      {fecha < desde && <Justificacion titulo="La fecha es anterior a la llegada" value={nota} onChange={onNota} />}
    </div>
  );
}

/** Varios productos marcados a la vez: todos bien, o todos a reclamo con su falla. */
function Lote({ lote, onListo }: { lote: Control[]; onListo: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [motivo, setMotivo] = useState("");
  const [aStock, setAStock] = useState(false);
  const [fecha, setFecha] = useState(hoyAR);
  const [nota, setNota] = useState("");
  const desde = lote.reduce((m, c) => ((c.desde ?? "") > m ? c.desde! : m), "");
  const [error, setError] = useState<string | null>(null);
  const guardar = (conFalla: boolean) => start(async () => {
    setError(null);
    const fotos = lote.flatMap((c) => { const el = document.querySelector(`[data-control="${c.id}"]`); return el ? [foto(el, `${cant(c.cantidad)} × ${c.producto}`)] : []; });
    for (const c of lote) {
      const r = await controlarItem(c.id, conFalla ? 0 : c.cantidad, conFalla ? motivo : "", fecha, fecha < (c.desde ?? "") ? nota : "", c.reposicion);
      if (!r.ok) { setError(`${c.producto}: ${r.error}`); router.refresh(); return; }
    }
    await lanzar(conFalla ? "/reclamos" : "/stock", fotos);
    onListo(); router.refresh();
  });
  return (
    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 rounded-xl bg-wash p-3">
        <b className="text-sm font-semibold">{lote.length} {lote.length === 1 ? "marcado" : "marcados"}</b>
        <input aria-label="Falla de los marcados" maxLength={300} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Si fallaron, ¿qué tienen?" className={inputCls + " h-9 min-w-[220px] flex-1"} />
        <button type="button" disabled={pending} aria-expanded={aStock} onClick={() => setAStock((v) => !v)} className="flex h-9 items-center gap-2 rounded-lg bg-[#16a34a] px-3 text-sm font-semibold text-white disabled:opacity-60"><Check className="size-4" /> Están bien</button>
        <button type="button" disabled={pending || !motivo.trim()} onClick={() => guardar(true)} className="flex h-9 items-center gap-2 rounded-lg border border-[#c0392b] bg-white px-3 text-sm font-semibold text-[#c0392b] disabled:opacity-40"><ThumbsDown className="size-4" /> Tienen fallas</button>
        <AnimatePresence initial={false}>
          {aStock && <motion.div key="f" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="w-full overflow-hidden">
            <div className="space-y-2 p-1">
              <FechaStock desde={desde} fecha={fecha} onFecha={setFecha} nota={nota} onNota={setNota} />
              <button type="button" disabled={pending || (fecha < desde && !justificado(nota))} onClick={() => guardar(false)} className="flex h-9 items-center gap-2 rounded-lg bg-[#16a34a] px-4 text-sm font-semibold text-white disabled:opacity-50"><Check className="size-4" /> {pending ? "Guardando…" : "Pasar al stock"}</button>
            </div>
          </motion.div>}
        </AnimatePresence>
        {error && <p role="alert" className="w-full text-xs text-[#c0392b]">{error}</p>}
      </div>
    </motion.div>
  );
}

function PorControlar({ c, puedeEscribir, marcado, onMarcar }: { c: Control; puedeEscribir: boolean; marcado: boolean; onMarcar: (si: boolean) => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [fallas, setFallas] = useState(false);
  const [aStock, setAStock] = useState(false);
  const [fecha, setFecha] = useState(hoyAR);
  const [nota, setNota] = useState("");
  const desde = c.desde ?? "";
  const faltaNota = fecha < desde && !justificado(nota);
  // Una fila por tipo de falla. Lo que no figura en ninguna entra al stock.
  const [filas, setFilas] = useState<Falla[]>([{ cuantas: c.cantidad === 1 ? "1" : "", que: "" }]);
  const [error, setError] = useState<string | null>(null);
  const n = totalFallas(filas), detalle = detalleFallas(filas);
  const valido = fallasCompletas(filas) && n <= c.cantidad && detalle.length <= 300;
  const guardar = (aprobadas: number, texto: string, origen: HTMLElement) => start(async () => {
    setError(null);
    // La foto se saca antes de guardar: al refrescar, la tarjeta ya no está.
    const tarjeta = origen.closest("article");
    const mal = Math.round((c.cantidad - aprobadas) * 1000) / 1000;
    const alStock = tarjeta && aprobadas > 0 ? foto(tarjeta, `${cant(aprobadas)} × ${c.producto}`) : null;
    const aReclamo = tarjeta && mal > 0 ? foto(tarjeta, `${cant(mal)} × ${c.producto}`) : null;
    const r = await controlarItem(c.id, aprobadas, texto, fecha, fecha < desde ? nota : "", c.reposicion);
    if (!r.ok) { setError(r.error); return; }
    await Promise.all([alStock && lanzar("/stock", [alStock]), aReclamo && lanzar("/reclamos", [aReclamo])]);
    router.refresh();
  });

  return (
    <motion.article data-control={c.id} layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 40 }} transition={RESORTE} className="rounded-xl border border-black/[.06] bg-white p-3 shadow-sm">
      <div className="flex flex-wrap items-center gap-3">
        {puedeEscribir && <Checkbox checked={marcado} onChange={onMarcar} label={<span className="sr-only">Marcar {c.producto}</span>} />}
        <span className="grid size-11 flex-none place-items-center rounded-xl bg-wash text-lg font-semibold tabular-nums">{cant(c.cantidad)}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{c.producto}{c.color && <span className="font-normal text-ink-60"> · {c.color}</span>}</p>
          <p className="text-xs text-ink-40">Pedido {nro(c.numero)} · {c.proveedor}{c.reposicion && <span className="font-semibold text-[#b45309]"> · Reposición de un reclamo</span>}</p>
        </div>
        {puedeEscribir && <div className="flex gap-2">
          <motion.button type="button" whileTap={{ scale: 0.94 }} disabled={pending} aria-expanded={aStock} onClick={() => { setAStock((v) => !v); setFallas(false); }}
            className="flex h-10 items-center gap-2 rounded-lg bg-[#16a34a] px-4 text-sm font-semibold text-white disabled:opacity-60"><Check className="size-4" /> {c.cantidad === 1 ? "Está bien" : "Todo bien"}</motion.button>
          <motion.button type="button" whileTap={{ scale: 0.94 }} disabled={pending} aria-expanded={fallas} onClick={() => { setFallas((v) => !v); setAStock(false); }}
            className={cn("flex h-10 items-center gap-2 rounded-lg border border-[#c0392b] px-4 text-sm font-semibold text-[#c0392b]", fallas && "bg-snow-red")}><ThumbsDown className="size-4" /> Tiene fallas</motion.button>
        </div>}
      </div>
      <AnimatePresence initial={false}>
        {aStock && (
          <motion.form key="stock" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden"
            onSubmit={(e) => { e.preventDefault(); if (!faltaNota) guardar(c.cantidad, "", e.currentTarget); }}>
            <div className="mt-3 space-y-2 border-t border-line px-1 pb-1 pt-3">
              <FechaStock desde={desde} fecha={fecha} onFecha={setFecha} nota={nota} onNota={setNota} />
              <button type="submit" disabled={pending || faltaNota} className="flex h-9 items-center gap-2 rounded-lg bg-[#16a34a] px-4 text-sm font-semibold text-white disabled:opacity-50"><Check className="size-4" /> {pending ? "Guardando…" : `Pasar ${cant(c.cantidad)} al stock`}</button>
            </div>
          </motion.form>
        )}
        {fallas && (
          <motion.form key="fallas" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden"
            onSubmit={(e) => { e.preventDefault(); if (valido && !faltaNota) guardar(Math.round((c.cantidad - n) * 1000) / 1000, detalle, e.currentTarget); }}>
            <div className="mt-3 space-y-2 border-t border-line px-1 pt-3">
              <FilasFallas filas={filas} onChange={setFilas} tope={c.cantidad} fijo={c.cantidad === 1} />
              {n < c.cantidad && <FechaStock desde={desde} fecha={fecha} onFecha={setFecha} nota={nota} onNota={setNota} />}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2">
                <p role="status" className={cn("text-sm font-medium tabular-nums", (n > c.cantidad || detalle.length > 300) && "text-[#c0392b]")}>
                  {n > c.cantidad ? `Anotaste ${cant(n)} falladas y llegaron ${cant(c.cantidad)}.` : detalle.length > 300 ? "El detalle es muy largo: acortá las descripciones."
                    : <><span className="text-[#15803d]">{cant(c.cantidad - n)} al stock</span> · <span className="text-[#c0392b]">{cant(n)} a reclamo</span></>}
                </p>
                <button type="submit" disabled={!valido || pending || (n < c.cantidad && faltaNota)} className={btnPrimary + " h-9 disabled:opacity-50"}>Confirmar control</button>
              </div>
            </div>
          </motion.form>
        )}
      </AnimatePresence>
      {error && <p role="alert" className="mt-2 text-xs text-[#c0392b]">{error}</p>}
    </motion.article>
  );
}
