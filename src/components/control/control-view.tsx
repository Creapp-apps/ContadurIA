"use client";
import { AnimatePresence, motion } from "motion/react";
import { Ban, Check, ClipboardCheck, FileWarning, Pencil, RefreshCcw, ThumbsDown, Undo2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { useEffect, useState, useTransition } from "react";
import { controlarItem, editarReclamo, resolverReclamo } from "@/app/(app)/control/actions";
import { lanzar } from "@/components/shell/proyectil";
import { Checkbox } from "@/components/ui/checkbox";
import { Drawer } from "@/components/ui/drawer";
import { inputCls } from "@/components/ui/fields";
import { Badge, Empty, PageHeader, btnGhost, btnPrimary } from "@/components/ui/page";
import { confirmar } from "@/lib/confirmar";
import { formatNum } from "@/lib/format";
import { FilasFallas, SEPARADOR, detalleFallas, fallasCompletas, leerFallas, totalFallas, type Falla } from "./fallas";
import { formatPesos } from "@/lib/pesos";
import { cn } from "@/lib/utils";

export type Control = {
  id: string; numero: number; proveedor: string; contacto: string; telefono: string | null;
  producto: string; color: string | null; precio: number; cantidad: number; sinRevisar: boolean;
  rechazadas: number; motivo: string | null; reclamo: string | null; nota: string | null;
};
// El generador de PDF es pesado: se baja recién al abrir un informe.
const InformeReclamo = dynamic(() => import("./informe-reclamo").then((m) => m.InformeReclamo), { ssr: false, loading: () => <p className="p-6 text-sm text-ink-40">Preparando el informe…</p> });
export type Empresa = { nombre: string; cuit: string | null; domicilio: string | null; telefono: string | null };
const cant = (n: number) => formatNum(n, n % 1 ? 2 : 0);
const nro = (n: number) => `#${String(n).padStart(5, "0")}`;
const RESORTE = { type: "spring", stiffness: 380, damping: 28 } as const;

export function ControlView({ controles, puedeEscribir, empresa }: { controles: Control[]; puedeEscribir: boolean; empresa: Empresa }) {
  const pendientes = controles.filter((c) => c.sinRevisar);
  const abiertos = controles.filter((c) => c.reclamo === "abierto");
  const perdido = controles.filter((c) => c.reclamo === "perdida").reduce((s, c) => s + c.precio * c.rechazadas, 0);
  const [enviado, setEnviado] = useState<string | null>(null);
  useEffect(() => { if (!enviado) return; const t = setTimeout(() => setEnviado(null), 5000); return () => clearTimeout(t); }, [enviado]);
  const [marcados, setMarcados] = useState<string[]>([]);
  const [informe, setInforme] = useState<Control[] | null>(null);
  const elegidos = abiertos.filter((c) => marcados.includes(c.id));
  // Una hoja de reclamo va a un solo proveedor.
  const proveedorElegido = elegidos[0]?.proveedor;
  const marcar = (id: string, si: boolean) => setMarcados((m) => (si ? [...m, id] : m.filter((x) => x !== id)));
  const [porMarcar, setPorMarcar] = useState<string[]>([]);
  const lote = pendientes.filter((c) => porMarcar.includes(c.id));
  const cerrados = controles.filter((c) => c.reclamo && c.reclamo !== "abierto").slice(-10).reverse();
  return (
    <>
      <PageHeader title="Control de calidad" subtitle="Lo que está bien pasa al stock. Lo fallado queda en reclamo y no se puede vender." />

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

      <section aria-label="Reclamos" className="space-y-2">
        <h2 className="flex items-center gap-2 font-semibold"><i className="size-2 rounded-full bg-[#c0392b]" />Reclamos al proveedor <span className="rounded-full bg-wash px-2 text-xs tabular-nums">{abiertos.length}</span></h2>
        {abiertos.length === 0 && <p className="rounded-xl border-2 border-dashed border-line p-5 text-center text-sm text-ink-40">Sin reclamos abiertos.</p>}
        <AnimatePresence initial={false}>
          {abiertos.map((c) => <Reclamo key={c.id} c={c} onEnviado={setEnviado} puedeEscribir={puedeEscribir} marcado={marcados.includes(c.id)} bloqueado={!!proveedorElegido && c.proveedor !== proveedorElegido} onMarcar={(si) => marcar(c.id, si)} onInforme={() => setInforme([c])} />)}
        </AnimatePresence>
        {abiertos.length > 0 && (
          // Toma lo marcado; si no marcaste nada, todo lo que está en reclamo (una hoja por proveedor).
          <div className="flex flex-wrap items-center gap-2">
            {(elegidos.length ? [proveedorElegido!] : [...new Set(abiertos.map((c) => c.proveedor))]).map((p) => {
              const hoja = elegidos.length ? elegidos : abiertos.filter((c) => c.proveedor === p);
              return (
                <motion.button key={p} type="button" whileTap={{ scale: 0.96 }} onClick={() => setInforme(hoja)} className={btnPrimary}>
                  <FileWarning className="size-4" /> Generar informe de reclamo · {p} ({hoja.length})
                </motion.button>
              );
            })}
          </div>
        )}
        {cerrados.length > 0 && (
          <details className="text-sm"><summary className="cursor-pointer text-ink-60">Reclamos cerrados ({cerrados.length}){perdido > 0 && <span className="ml-2 font-semibold text-[#c0392b]">Perdido: {formatPesos(perdido)}</span>}</summary>
            <ul className="mt-2 space-y-1">
              {cerrados.map((c) => <li key={c.id} className="rounded-lg bg-wash px-3 py-2"><b className="font-medium">{cant(c.rechazadas)} × {c.producto}</b> · {nro(c.numero)} · {c.reclamo === "repuesto" ? "Repuesto y cargado al stock" : c.reclamo === "perdida" ? <b className="text-[#c0392b]">Pérdida {formatPesos(c.precio * c.rechazadas)}</b> : "Devolvieron la plata"}{c.nota && ` · ${c.nota}`}</li>)}
            </ul>
          </details>
        )}
      </section>
      <AnimatePresence>
        {enviado && <motion.p role="status" initial={{ x: "110%" }} animate={{ x: 0 }} exit={{ x: "110%" }} transition={RESORTE}
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl bg-[#16a34a] px-4 py-3 text-sm font-semibold text-white shadow-[0_16px_40px_rgba(22,163,74,.35)]"><Check className="size-4" /> {enviado}</motion.p>}
      </AnimatePresence>
      <Drawer open={!!informe} onClose={() => setInforme(null)} title="Informe de reclamo" subtitle={informe?.[0].proveedor} width={640}>
        {informe && <InformeReclamo reclamos={informe} empresa={empresa} />}
      </Drawer>
    </>
  );
}

/** Varios productos marcados a la vez: todos bien, o todos a reclamo con su falla. */
function Lote({ lote, onListo }: { lote: Control[]; onListo: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const guardar = (conFalla: boolean) => start(async () => {
    setError(null);
    for (const c of lote) {
      const r = await controlarItem(c.id, conFalla ? 0 : c.cantidad, conFalla ? motivo : "");
      if (!r.ok) { setError(`${c.producto}: ${r.error}`); router.refresh(); return; }
    }
    onListo(); router.refresh();
  });
  return (
    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 rounded-xl bg-wash p-3">
        <b className="text-sm font-semibold">{lote.length} {lote.length === 1 ? "marcado" : "marcados"}</b>
        <input aria-label="Falla de los marcados" maxLength={300} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Si fallaron, ¿qué tienen?" className={inputCls + " h-9 min-w-[220px] flex-1"} />
        <button type="button" disabled={pending} onClick={() => guardar(false)} className="flex h-9 items-center gap-2 rounded-lg bg-[#16a34a] px-3 text-sm font-semibold text-white disabled:opacity-60"><Check className="size-4" /> Están bien</button>
        <button type="button" disabled={pending || !motivo.trim()} onClick={() => guardar(true)} className="flex h-9 items-center gap-2 rounded-lg border border-[#c0392b] bg-white px-3 text-sm font-semibold text-[#c0392b] disabled:opacity-40"><ThumbsDown className="size-4" /> Tienen fallas</button>
        {error && <p role="alert" className="w-full text-xs text-[#c0392b]">{error}</p>}
      </div>
    </motion.div>
  );
}

function PorControlar({ c, puedeEscribir, marcado, onMarcar }: { c: Control; puedeEscribir: boolean; marcado: boolean; onMarcar: (si: boolean) => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [fallas, setFallas] = useState(false);
  // Una fila por tipo de falla. Lo que no figura en ninguna entra al stock.
  const [filas, setFilas] = useState<Falla[]>([{ cuantas: c.cantidad === 1 ? "1" : "", que: "" }]);
  const [error, setError] = useState<string | null>(null);
  const n = totalFallas(filas), detalle = detalleFallas(filas);
  const valido = fallasCompletas(filas) && n <= c.cantidad && detalle.length <= 300;
  const guardar = (aprobadas: number, texto: string, origen: HTMLElement) => start(async () => {
    setError(null);
    const tarjeta = origen.closest("article") as HTMLElement | null;
    const r = await controlarItem(c.id, aprobadas, texto);
    if (!r.ok) { setError(r.error); return; }
    if (tarjeta && aprobadas > 0) { tarjeta.dataset.itemPedido = `${cant(aprobadas)} × ${c.producto}`; await lanzar("/stock", [tarjeta]); tarjeta.getAnimations().forEach((a) => a.cancel()); }
    router.refresh();
  });

  return (
    <motion.article layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 40 }} transition={RESORTE} className="rounded-xl border border-black/[.06] bg-white p-3 shadow-sm">
      <div className="flex flex-wrap items-center gap-3">
        {puedeEscribir && <Checkbox checked={marcado} onChange={onMarcar} label={<span className="sr-only">Marcar {c.producto}</span>} />}
        <span className="grid size-11 flex-none place-items-center rounded-xl bg-wash text-lg font-semibold tabular-nums">{cant(c.cantidad)}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{c.producto}{c.color && <span className="font-normal text-ink-60"> · {c.color}</span>}</p>
          <p className="text-xs text-ink-40">Pedido {nro(c.numero)} · {c.proveedor}</p>
        </div>
        {puedeEscribir && <div className="flex gap-2">
          <motion.button type="button" whileTap={{ scale: 0.94 }} disabled={pending} onClick={(e) => guardar(c.cantidad, "", e.currentTarget)}
            className="flex h-10 items-center gap-2 rounded-lg bg-[#16a34a] px-4 text-sm font-semibold text-white disabled:opacity-60"><Check className="size-4" /> {c.cantidad === 1 ? "Está bien" : "Todo bien"}</motion.button>
          <motion.button type="button" whileTap={{ scale: 0.94 }} disabled={pending} aria-expanded={fallas} onClick={() => setFallas((v) => !v)}
            className={cn("flex h-10 items-center gap-2 rounded-lg border border-[#c0392b] px-4 text-sm font-semibold text-[#c0392b]", fallas && "bg-snow-red")}><ThumbsDown className="size-4" /> Tiene fallas</motion.button>
        </div>}
      </div>
      <AnimatePresence initial={false}>
        {fallas && (
          <motion.form initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden"
            onSubmit={(e) => { e.preventDefault(); if (valido) guardar(Math.round((c.cantidad - n) * 1000) / 1000, detalle, e.currentTarget); }}>
            <div className="mt-3 space-y-2 border-t border-line px-1 pt-3">
              <FilasFallas filas={filas} onChange={setFilas} tope={c.cantidad} fijo={c.cantidad === 1} />
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2">
                <p role="status" className={cn("text-sm font-medium tabular-nums", (n > c.cantidad || detalle.length > 300) && "text-[#c0392b]")}>
                  {n > c.cantidad ? `Anotaste ${cant(n)} falladas y llegaron ${cant(c.cantidad)}.` : detalle.length > 300 ? "El detalle es muy largo: acortá las descripciones."
                    : <><span className="text-[#15803d]">{cant(c.cantidad - n)} al stock</span> · <span className="text-[#c0392b]">{cant(n)} a reclamo</span></>}
                </p>
                <button type="submit" disabled={!valido || pending} className={btnPrimary + " h-9 disabled:opacity-50"}>Confirmar control</button>
              </div>
            </div>
          </motion.form>
        )}
      </AnimatePresence>
      {error && <p role="alert" className="mt-2 text-xs text-[#c0392b]">{error}</p>}
    </motion.article>
  );
}

function Reclamo({ c, puedeEscribir, marcado, bloqueado, onMarcar, onInforme, onEnviado }: { onEnviado: (m: string) => void; c: Control; puedeEscribir: boolean; marcado: boolean; bloqueado: boolean; onMarcar: (si: boolean) => void; onInforme: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [filas, setFilas] = useState<Falla[] | null>(null);
  const n = filas ? totalFallas(filas) : 0, detalle = filas ? detalleFallas(filas) : "";
  const vuelven = Math.round((c.rechazadas - n) * 1000) / 1000;
  const ninguna = !!filas && filas.length === 1 && n === 0;
  const valido = !!filas && (ninguna || (fallasCompletas(filas) && detalle.length <= 300)) && n <= c.cantidad && (vuelven !== 0 || detalle !== c.motivo);
  const unidades = (v: number) => `${cant(v)} ${v === 1 ? "unidad" : "unidades"}`;
  const corregir = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!valido) return;
    const tarjeta = e.currentTarget.closest("article") as HTMLElement;
    start(async () => {
      setError(null);
      const r = await editarReclamo(c.id, n, ninguna ? "" : detalle);
      if (!r.ok) { setError(r.error); return; }
      setFilas(null);
      if (vuelven > 0) {
        const aviso = `${unidades(vuelven)} ${vuelven === 1 ? "enviada" : "enviadas"} a stock`;
        tarjeta.dataset.itemPedido = aviso;
        await lanzar("/stock", [tarjeta]);
        tarjeta.getAnimations().forEach((a) => a.cancel());
        onEnviado(aviso);
      }
      router.refresh();
    });
  };
  const cerrar = async (resultado: "repuesto" | "reintegrado" | "perdida") => {
    const ok = await confirmar(resultado === "perdida"
      ? { titulo: "¿Darlo por perdido?", mensaje: `El proveedor no reconoce la falla. ${cant(c.rechazadas)} × ${c.producto} (${formatPesos(c.precio * c.rechazadas)}) quedan como pérdida: no entran al stock y el reclamo se cierra. No se puede deshacer.`, confirmar: "Sí, es pérdida", peligro: true }
      : resultado === "repuesto"
      ? { titulo: "¿Ya llegó el cambio en buen estado?", mensaje: `Entran ${cant(c.rechazadas)} × ${c.producto} al stock y el reclamo se cierra.`, confirmar: "Sí, cargar al stock" }
      : { titulo: "¿El proveedor devolvió la plata?", mensaje: `Se cierra el reclamo. No entra nada al stock. Importe de la mercadería: ${formatPesos(c.precio * c.rechazadas)}.`, confirmar: "Sí, la devolvió" });
    if (!ok) return;
    start(async () => { const r = await resolverReclamo(c.id, resultado, ""); if (!r.ok) setError(r.error); else router.refresh(); });
  };
  return (
    <motion.article layout initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, x: 40 }} transition={RESORTE} className="rounded-xl border border-[#c0392b]/40 bg-[#c0392b]/[.04] p-3">
      <div className="flex flex-wrap items-center gap-3">
        <span className={cn(bloqueado && "pointer-events-none opacity-30")}><Checkbox checked={marcado} onChange={onMarcar} label={<span className="sr-only">Incluir {c.producto} en el informe</span>} /></span>
        <span className="grid size-11 flex-none place-items-center rounded-xl bg-snow-red text-lg font-semibold tabular-nums text-[#c0392b]">{cant(c.rechazadas)}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{c.producto} <Badge tone="red">No vendible</Badge></p>
          {(c.motivo ?? "").split(SEPARADOR).map((m, i) => <p key={i} className="text-sm">{m}</p>)}
          <p className="text-xs text-ink-40">Pedido {nro(c.numero)} · {c.proveedor} · {formatPesos(c.precio * c.rechazadas)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={onInforme} className={btnGhost + " bg-white"}><FileWarning className="size-4" /> Informe</button>
          {puedeEscribir && <>
            <button type="button" aria-expanded={!!filas} onClick={() => setFilas((f) => (f ? null : leerFallas(c.motivo ?? "", c.rechazadas)))} className={btnGhost + " bg-white"}><Pencil className="size-4" /> Editar</button>
            <button type="button" disabled={pending} onClick={() => void cerrar("repuesto")} className={btnGhost + " bg-white"}><RefreshCcw className="size-4" /> Me lo repusieron</button>
            <button type="button" disabled={pending} onClick={() => void cerrar("reintegrado")} className={btnGhost + " bg-white"}><Undo2 className="size-4" /> Me devolvieron la plata</button>
            <button type="button" disabled={pending} onClick={() => void cerrar("perdida")} className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#c0392b] px-3 text-sm font-semibold text-white hover:bg-[#a93226] disabled:opacity-60"><Ban className="size-4" /> Pérdida</button>
          </>}
        </div>
      </div>
      <AnimatePresence initial={false}>
        {filas && (
          <motion.form initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden" onSubmit={corregir}>
            <div className="mt-3 space-y-2 border-t border-[#c0392b]/20 px-1 pt-3">
              <FilasFallas filas={filas} onChange={setFilas} tope={c.cantidad} />
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <p role="status" className={cn("text-sm font-medium", n > c.cantidad && "text-[#c0392b]")}>
                  {n > c.cantidad ? `Llegaron ${cant(c.cantidad)}: no pueden fallar ${cant(n)}.` : vuelven > 0 ? <span className="text-[#15803d]">{unidades(vuelven)} {vuelven === 1 ? "vuelve" : "vuelven"} al stock{n === 0 ? " y el reclamo se cierra" : ""}.</span>
                    : vuelven < 0 ? <span className="text-[#c0392b]">{unidades(-vuelven)} {vuelven === -1 ? "sale" : "salen"} del stock.</span> : "La cantidad no cambia."}
                </p>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setFilas(null)} className={btnGhost}>Cancelar</button>
                  <button type="submit" disabled={!valido || pending} className={btnPrimary + " disabled:opacity-50"}>{pending ? "Guardando…" : "Guardar corrección"}</button>
                </div>
              </div>
            </div>
          </motion.form>
        )}
      </AnimatePresence>
      {error && <p role="alert" className="mt-2 text-xs text-[#c0392b]">{error}</p>}
    </motion.article>
  );
}
