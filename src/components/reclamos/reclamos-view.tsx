"use client";
import { faltaCorreccion } from "@/lib/faltantes";
import { AnimatePresence, motion } from "motion/react";
import { Ban, Check, FileWarning, MessageSquarePlus, Pencil, RefreshCcw, ShieldCheck, Undo2 } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { editarReclamo } from "@/app/(app)/control/actions";
import { anotarReclamo } from "@/app/(app)/reclamos/actions";
import type { Control, Empresa } from "@/components/control/control-view";
import { FilasFallas, SEPARADOR, detalleFallas, fallasCompletas, leerFallas, totalFallas, type Falla } from "@/components/control/fallas";
import { lanzar } from "@/components/shell/proyectil";
import { Cierre, type Resultado } from "./cierre";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/ui/date-picker";
import { Drawer } from "@/components/ui/drawer";
import { inputCls } from "@/components/ui/fields";
import { Badge, Empty, PageHeader, Segmented, btnGhost, btnPrimary } from "@/components/ui/page";
import { Select } from "@/components/ui/select";
import { formatNum } from "@/lib/format";
import { formatPesos } from "@/lib/pesos";
import { cn } from "@/lib/utils";

export type Nota = { id: string; texto: string; autor: string | null; fecha: string };
export type ReclamoVista = Control & { pedidoId: string; fecha: string; resuelto: string | null; notas: Nota[]; pasos: { fecha: string; titulo: string }[]; reintegro: number | null; fallado: number };
const InformeReclamo = dynamic(() => import("@/components/control/informe-reclamo").then((m) => m.InformeReclamo), { ssr: false, loading: () => <p className="p-6 text-sm text-ink-40">Preparando el informe…</p> });
const cant = (n: number) => formatNum(n, n % 1 ? 2 : 0);
const nro = (n: number) => `#${String(n).padStart(5, "0")}`;
const fechaCorta = (f: string) => f.split("-").reverse().join("/");
const dias = (desde: string, hasta: string) => Math.round((Date.parse(hasta) - Date.parse(desde)) / 86_400_000);
const hace = (n: number) => (n === 0 ? "de hoy" : n === 1 ? "hace 1 día" : `hace ${n} días`);
const RESORTE = { type: "spring", stiffness: 380, damping: 28 } as const;
const CERRADO: Record<string, string> = { repuesto: "Repuesto y controlado", reintegrado: "Devolvieron la plata", perdida: "Pérdida" };

export function ReclamosView({ reclamos, hoy, puedeEscribir, empresa }: { reclamos: ReclamoVista[]; hoy: string; puedeEscribir: boolean; empresa: Empresa }) {
  const [vista, setVista] = useState<"abiertos" | "cerrados">("abiertos");
  const [proveedor, setProveedor] = useState("");
  const [orden, setOrden] = useState("");
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [marcados, setMarcados] = useState<string[]>([]);
  const [informe, setInforme] = useState<ReclamoVista[] | null>(null);
  const [enviado, setEnviado] = useState<string | null>(null);
  useEffect(() => { if (!enviado) return; const t = setTimeout(() => setEnviado(null), 5000); return () => clearTimeout(t); }, [enviado]);

  const abiertos = reclamos.filter((r) => r.reclamo === "abierto");
  const cerrados = reclamos.filter((r) => r.reclamo !== "abierto");
  const visibles = (vista === "abiertos" ? abiertos : cerrados).filter((r) =>
    (!proveedor || r.proveedor === proveedor) && (!orden || String(r.numero) === orden) && (!desde || r.fecha >= desde) && (!hasta || r.fecha <= hasta));
  const total = visibles.reduce((s, r) => s + r.precio * r.rechazadas, 0);
  const filtrando = !!(proveedor || orden || desde || hasta);
  // Lo marcado que un filtro esconde no entra en el informe. Una hoja va a un solo proveedor.
  const elegidos = visibles.filter((r) => r.reclamo === "abierto" && marcados.includes(r.id));
  const proveedorElegido = elegidos[0]?.proveedor;
  const proveedores = [...new Set(reclamos.map((r) => r.proveedor))].sort((a, b) => a.localeCompare(b));
  const ordenes = [...new Set(reclamos.map((r) => r.numero))].sort((a, b) => b - a);

  return (
    <>
      <PageHeader title="Reclamos" subtitle="Lo que falló en el control de calidad, hasta que el proveedor responda."
        action={<Segmented id="reclamos-vista" value={vista} onChange={setVista} options={[["abiertos", `Abiertos (${abiertos.length})`], ["cerrados", `Cerrados (${cerrados.length})`]]} />} />

      <div className="flex flex-wrap items-center gap-2">
        <Select value={proveedor} onChange={setProveedor} placeholder="Todos los proveedores" options={proveedores.map((p) => [p, p] as const)} className="h-10 w-56" aria-label="Proveedor" />
        <Select value={orden} onChange={setOrden} placeholder="Todas las órdenes" options={ordenes.map((n) => [String(n), `Orden ${nro(n)}`] as const)} className="h-10 w-48" aria-label="Orden de compra" />
        <span className="text-sm text-ink-60">Desde</span><DatePicker value={desde} onChange={setDesde} className="w-40" aria-label="Desde" />
        <span className="text-sm text-ink-60">Hasta</span><DatePicker value={hasta} onChange={setHasta} className="w-40" aria-label="Hasta" />
        {filtrando && <button type="button" onClick={() => { setProveedor(""); setOrden(""); setDesde(""); setHasta(""); }} className={btnGhost}>Quitar filtros</button>}
        <p className="ml-auto text-sm text-ink-60">{visibles.length} {visibles.length === 1 ? "reclamo" : "reclamos"} · <b className="tabular-nums text-ink">{formatPesos(total)}</b></p>
      </div>

      {visibles.length === 0 ? (
        <Empty icon={ShieldCheck} title={filtrando ? "Ningún reclamo coincide" : vista === "abiertos" ? "Sin reclamos abiertos" : "Todavía no cerraste reclamos"}
          text={filtrando ? "Probá con otros filtros." : "Cuando algo falle en el control de calidad, aparece acá."} />
      ) : (
        <div className="space-y-2">
          <AnimatePresence initial={false}>
            {visibles.map((r) => <Reclamo key={r.id} c={r} hoy={hoy} onEnviado={setEnviado} puedeEscribir={puedeEscribir} marcado={marcados.includes(r.id)} bloqueado={!!proveedorElegido && r.proveedor !== proveedorElegido}
              onMarcar={(si) => setMarcados((m) => (si ? [...m, r.id] : m.filter((x) => x !== r.id)))} onInforme={() => setInforme([r])} />)}
          </AnimatePresence>
        </div>
      )}

      {vista === "abiertos" && visibles.length > 0 && (
        // Toma lo marcado; si no marcaste nada, todo lo que se ve (una hoja por proveedor).
        <div className="flex flex-wrap items-center gap-2">
          {(elegidos.length ? [proveedorElegido!] : [...new Set(visibles.map((r) => r.proveedor))]).map((p) => {
            const hoja = elegidos.length ? elegidos : visibles.filter((r) => r.proveedor === p);
            return (
              <motion.button key={p} type="button" whileTap={{ scale: 0.96 }} onClick={() => setInforme(hoja)} className={btnPrimary}>
                <FileWarning className="size-4" /> Generar informe de reclamo · {p} ({hoja.length})
              </motion.button>
            );
          })}
        </div>
      )}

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

function Seguimiento({ r, puedeEscribir }: { r: ReclamoVista; puedeEscribir: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [texto, setTexto] = useState("");
  const [error, setError] = useState<string | null>(null);
  const anotar = (e: React.FormEvent) => {
    e.preventDefault();
    if (!texto.trim()) return;
    start(async () => {
      setError(null);
      const res = await anotarReclamo(r.id, texto);
      if (!res.ok) { setError(res.error); return; }
      setTexto(""); router.refresh();
    });
  };
  return (
    <div className="mt-3 space-y-2 border-t border-line pt-3">
      {r.notas.length > 0 && (
        <ul className="space-y-1 text-sm">
          {r.notas.map((n) => <li key={n.id} className="flex gap-3"><span className="flex-none tabular-nums text-ink-40">{fechaCorta(n.fecha)}</span><span className="min-w-0 break-words">{n.texto}{n.autor && <span className="text-xs text-ink-40"> · {n.autor}</span>}</span></li>)}
        </ul>
      )}
      {puedeEscribir && (
        <form onSubmit={anotar} className="flex gap-2">
          <input aria-label={`Nota de seguimiento de ${r.producto}`} maxLength={500} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Anotá el seguimiento: llamé, mandan el cambio el lunes…" className={inputCls + " h-9 min-w-0 flex-1"} />
          <button type="submit" disabled={pending || !texto.trim()} className={btnGhost + " h-9 bg-white disabled:opacity-50"}><MessageSquarePlus className="size-4" /> Anotar</button>
        </form>
      )}
      {error && <p role="alert" className="text-xs text-[#c0392b]">{error}</p>}
    </div>
  );
}

function Reclamo({ c, hoy, puedeEscribir, marcado, bloqueado, onMarcar, onInforme, onEnviado }: { onEnviado: (m: string) => void; hoy: string; c: ReclamoVista; puedeEscribir: boolean; marcado: boolean; bloqueado: boolean; onMarcar: (si: boolean) => void; onInforme: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [filas, setFilas] = useState<Falla[] | null>(null);
  const n = filas ? totalFallas(filas) : 0, detalle = filas ? detalleFallas(filas) : "";
  const vuelven = Math.round((c.rechazadas - n) * 1000) / 1000;
  const ninguna = !!filas && filas.length === 1 && n === 0;
  const falta = filas ? faltaCorreccion({ filasCompletas: fallasCompletas(filas), ninguna, largo: detalle.length, pasan: n > c.cantidad, cambio: vuelven !== 0 || detalle !== c.motivo }) : null;
  const valido = !!filas && !falta;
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
  const [cierre, setCierre] = useState<Resultado | null>(null);
  const elegir = (r: Resultado) => { setFilas(null); setCierre((v) => (v === r ? null : r)); };
  const abierto = c.reclamo === "abierto";
  return (
    <motion.article layout initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, x: 40 }} transition={RESORTE} className={cn("rounded-xl border p-3", abierto ? "border-[#c0392b]/40 bg-[#c0392b]/[.04]" : "border-line bg-white")}>
      <div className="flex flex-wrap items-center gap-3">
        {abierto && <span className={cn(bloqueado && "pointer-events-none opacity-30")}><Checkbox checked={marcado} onChange={onMarcar} label={<span className="sr-only">Incluir {c.producto} en el informe</span>} /></span>}
        <span className="grid size-11 flex-none place-items-center rounded-xl bg-snow-red text-lg font-semibold tabular-nums text-[#c0392b]">{cant(c.rechazadas)}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{c.producto} <Badge tone={c.reclamo === "repuesto" || c.reclamo === "reintegrado" ? "green" : "red"}>{abierto ? "No vendible" : CERRADO[c.reclamo!]}{c.reclamo === "reintegrado" && c.reintegro != null && `: ${formatPesos(c.reintegro)} por ${cant(c.rechazadas)} u.`}</Badge></p>
          {(c.motivo ?? "").split(SEPARADOR).map((m, i) => <p key={i} className="text-sm">{m}</p>)}
          <p className="text-xs text-ink-40"><Link href={`/pedidos/${c.pedidoId}`} className="underline">Orden {nro(c.numero)}</Link> · {c.proveedor} · {formatPesos(c.precio * c.rechazadas)}{abierto && !!c.repuestas && <span className="font-semibold text-[#15803d]"> · ya repusieron {cant(c.repuestas)}</span>}</p>
          {abierto && !!c.porRevisar && <p className="text-xs font-semibold text-[#b45309]">{cant(c.porRevisar)} repuestas esperan <Link href="/control" className="underline">control de calidad</Link>. Controlalas antes de cerrar de otra forma.</p>}
          <p className="text-xs text-ink-60">Reclamado el {fechaCorta(c.fecha)} · {abierto ? hace(dias(c.fecha, hoy)) : c.resuelto ? `cerrado el ${fechaCorta(c.resuelto)}` : "cerrado"}{c.nota && ` · ${c.nota}`}</p>
        </div>
        {abierto && <div className="flex flex-wrap gap-2">
          <button type="button" onClick={onInforme} className={btnGhost + " bg-white"}><FileWarning className="size-4" /> Informe</button>
          {puedeEscribir && <>
            {!c.repuestas && !c.porRevisar && <button type="button" aria-expanded={!!filas} onClick={() => { setCierre(null); setFilas((f) => (f ? null : leerFallas(c.motivo ?? "", c.rechazadas))); }} className={btnGhost + " bg-white"}><Pencil className="size-4" /> Editar</button>}
            {c.rechazadas > (c.porRevisar ?? 0) && <button type="button" disabled={pending} aria-expanded={cierre === "repuesto"} onClick={() => elegir("repuesto")} className={btnGhost + " bg-white"}><RefreshCcw className="size-4" /> Me lo repusieron</button>}
            {!c.porRevisar && <button type="button" disabled={pending} aria-expanded={cierre === "reintegrado"} onClick={() => elegir("reintegrado")} className={btnGhost + " bg-white"}><Undo2 className="size-4" /> Me devolvieron la plata</button>}
            {!c.porRevisar && <button type="button" disabled={pending} aria-expanded={cierre === "perdida"} onClick={() => elegir("perdida")} className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#c0392b] px-3 text-sm font-semibold text-white hover:bg-[#a93226] disabled:opacity-60"><Ban className="size-4" /> Pérdida</button>}
          </>}
        </div>}
      </div>
      {c.pasos.length > 0 && (
        <div className="mt-3 border-t border-line pt-2">
          <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-40">Paso a paso</p>
          <ol className="space-y-0.5 text-sm">
            {c.pasos.map((p, i) => <li key={i} className="flex gap-3"><span className="flex-none tabular-nums text-ink-40">{fechaCorta(p.fecha)}</span><span className="min-w-0">{p.titulo}</span></li>)}
          </ol>
          {c.fallado > 0 && <Link href="/stock" className="mt-1 inline-block text-xs font-semibold text-[#c2410c] hover:underline">{cant(c.fallado)} en stock fallado · dales salida desde Stock, «Productos no vendibles»</Link>}
        </div>
      )}
      <AnimatePresence initial={false}>
        {filas && (
          <motion.form initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden" onSubmit={corregir}>
            <div className="mt-3 space-y-2 border-t border-[#c0392b]/20 px-1 pt-3">
              <FilasFallas filas={filas} onChange={setFilas} tope={c.cantidad} />
              {falta && n <= c.cantidad && <p role="alert" className="rounded-lg border border-[#d97706] bg-[#fef3c7] px-3 py-2 text-sm text-[#92400e]">Para guardar: {falta}</p>}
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
      <AnimatePresence initial={false}>
        {abierto && cierre && <Cierre key={cierre} id={c.id} resultado={cierre} unidades={c.rechazadas - (c.porRevisar ?? 0)} producto={c.producto} importe={c.precio * c.rechazadas} flete={(c.fletePorUnidad ?? 0) * c.rechazadas} onCancel={() => setCierre(null)} onDone={() => { setCierre(null); router.refresh(); }} />}
      </AnimatePresence>
      {error && <p role="alert" className="mt-2 text-xs text-[#c0392b]">{error}</p>}
      <Seguimiento r={c} puedeEscribir={puedeEscribir} />
    </motion.article>
  );
}
