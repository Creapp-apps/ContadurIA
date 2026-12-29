"use client";
import { AnimatePresence, LayoutGroup, motion, useDragControls, type PanInfo } from "motion/react";
import { Banknote, Check, ClipboardCheck, Eye, GripVertical, MessageCircle, PackageCheck, Plus, Truck, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useRef, useState, useTransition } from "react";
import { anularMovimiento, despacharPedido, eliminarPedido, enviarAControl, guardarCostosEnvio, itemsPedido, registrarPago } from "@/app/(app)/pedidos/actions";
import { EliminarPedido } from "./eliminar-pedido";
import { Despacho } from "@/components/pedidos/despacho";
import { Recepcion } from "@/components/pedidos/recepcion";
import { CampoCotizacion, useCotizacion } from "@/components/ui/campo-cotizacion";
import { formatUsd } from "@/lib/use-dolar";
import { Drawer } from "@/components/ui/drawer";
import { inputCls } from "@/components/ui/fields";
import { InputPesos, numeroAPesos, pesosANumero } from "@/components/ui/input-pesos";
import { lanzar } from "@/components/shell/proyectil";
import { PageHeader, btnPrimary } from "@/components/ui/page";
import { Panel, usePopover } from "@/components/ui/popover";
import { confirmar } from "@/lib/confirmar";
import { fechaCorta, formatARS } from "@/lib/format";
import { formatPesos } from "@/lib/pesos";
import { cn } from "@/lib/utils";
import { PLANTILLAS, enlaceWhatsApp, numeroWhatsApp } from "./plantillas";

export type Tarjeta = {
  id: string; numero: number; fecha: string; estado: string; total: number; envio: number; otros: number;
  proveedorId: string; proveedor: string; contacto: string; telefono: string | null; items: string[];
  movimientos: { id: string; monto: number; motivo: string; fecha: string }[];
  porStockear: number;
  usd: { saldo: number; restoArs: number } | null;
};
const pagado = (t: Tarjeta) => t.movimientos.reduce((s, m) => s + Math.round(m.monto * 100), 0) / 100;
const saldoDe = (t: Tarjeta) => Math.round((t.total - pagado(t)) * 100) / 100;
type Columna = "proceso" | "camino" | "recibido";

/** El estado sale de la plata, no se elige a mano: así nunca contradice al saldo. */
const ESTADOS_PAGO = {
  apagar: { titulo: "A pagar", cls: "bg-[#fef08a] text-[#713f12]" },
  parcial: { titulo: "Pago parcial", cls: "bg-[#dbeafe] text-[#1e40af]" },
  total: { titulo: "Pago total", cls: "bg-[#dcfce7] text-[#166534]" },
} as const;
/** Motivos ya cargados: se eligen tocando y se leen de un vistazo. Se guardan unidos por « · ». */
const MOTIVOS = [["Seña", "Cuota", "Contra entrega"], ["Transferencia", "Efectivo", "Cheque", "eCheq", "Tarjeta"]] as const;
function ChipsPago({ motivo }: { motivo: string }) {
  return (
    <span className="flex flex-wrap items-center gap-1" title={motivo}>
      {motivo.split(" · ").map((parte, i) => {
        const tipo = Object.values(ESTADOS_PAGO).find((e) => e.titulo === parte);
        const conocido = MOTIVOS.some((g) => (g as readonly string[]).includes(parte));
        return <span key={i} className={tipo ? cn("rounded-full px-2 py-px font-semibold", tipo.cls) : conocido ? "rounded-full border border-line bg-white px-2 py-px font-medium text-ink-60" : "min-w-0 truncate text-ink-60"}>{parte}</span>;
      })}
    </span>
  );
}
const estadoDePago = (t: Tarjeta) => ESTADOS_PAGO[saldoDe(t) <= 0 ? "total" : pagado(t) > 0 ? "parcial" : "apagar"];

const COLUMNAS: { id: Columna; titulo: string; ayuda: string; color: string }[] = [
  { id: "proceso", titulo: "En proceso", ayuda: "Acordando envío y costos", color: "bg-[#c2410c]" },
  { id: "camino", titulo: "En camino", ayuda: "El proveedor ya despachó", color: "bg-[#eab308]" },
  { id: "recibido", titulo: "Recibido", ayuda: "Soltá acá cuando llegue", color: "bg-[#16a34a]" },
];
const columnaDe = (estado: string): Columna => (estado === "recibido" ? "recibido" : estado === "en_camino" ? "camino" : "proceso");
const REBOTE = { type: "spring", stiffness: 520, damping: 24, mass: 0.8 } as const;
type ItemsRecepcion = Awaited<ReturnType<typeof itemsPedido>>;

export function PipelineView({ tarjetas, empresa, puedeEscribir }: { tarjetas: Tarjeta[]; empresa: string; puedeEscribir: boolean }) {
  const router = useRouter();
  const [, start] = useTransition();
  const [lista, setLista] = useState(tarjetas);
  const [origen, setOrigen] = useState(tarjetas);
  if (origen !== tarjetas) { setOrigen(tarjetas); setLista(tarjetas); }
  const [sobre, setSobre] = useState<Columna | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [borrar, setBorrar] = useState<Tarjeta | null>(null);
  const [errorBorrar, setErrorBorrar] = useState<string | null>(null);
  const [borrando, startBorrado] = useTransition();
  const cerrarBorrado = useCallback(() => setBorrar(null), []);
  const eliminar = (t: Tarjeta) => startBorrado(async () => {
    setErrorBorrar(null);
    const r = await eliminarPedido(t.id);
    if (!r.ok) { setErrorBorrar(r.error); return; }
    setLista((l) => l.filter((x) => x.id !== t.id)); setBorrar(null); router.refresh();
  });
  const [despacho, setDespacho] = useState<Tarjeta | null>(null);
  const despachar = (t: Tarjeta, envio: number) => {
    setDespacho(null);
    setLista((l) => l.map((x) => (x.id === t.id ? { ...x, estado: "en_camino", envio, total: x.total - x.envio + envio } : x)));
    start(async () => {
      const r = await despacharPedido(t.id, envio);
      if (!r.ok) { setLista((l) => l.map((x) => (x.id === t.id ? t : x))); setAviso(r.error); }
      router.refresh();
    });
  };
  const [recepcion, setRecepcion] = useState<{ t: Tarjeta; items: ItemsRecepcion } | null>(null);
  const columnas = useRef<Partial<Record<Columna, HTMLElement>>>({});

  const columnaEn = ({ point }: PanInfo): Columna | null => {
    const x = point.x - window.scrollX, y = point.y - window.scrollY;
    return COLUMNAS.find((c) => { const r = columnas.current[c.id]?.getBoundingClientRect(); return r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; })?.id ?? null;
  };

  const mover = async (t: Tarjeta, destino: Columna) => {
    const actual = columnaDe(t.estado);
    if (destino === actual) return;
    setAviso(null);
    if (actual === "proceso" && destino === "camino") {
      // Con el envío ya cargado no hay nada que preguntar.
      if (t.envio > 0) despachar(t, t.envio); else setDespacho(t);
    } else if (actual === "camino" && destino === "recibido") {
      const items = await itemsPedido(t.id);
      if (!items.length) { setAviso("No pudimos leer los productos del pedido."); return; }
      setRecepcion({ t, items });
    } else {
      setAviso(actual === "proceso" ? "Primero tiene que pasar por «En camino»." : "Un pedido despachado o recibido no vuelve atrás. Si hubo un error, anulalo desde el pedido.");
    }
  };

  return (
    <>
      <PageHeader title="Pipeline" subtitle="Arrastrá cada pedido a medida que avanza"
        action={puedeEscribir && <Link href="/pedidos/nuevo" className={btnPrimary}><Plus className="size-4" /> Nuevo pedido</Link>} />
      <AnimatePresence>
        {aviso && <motion.p key={aviso} role="alert" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="rounded-xl bg-snow-yellow px-4 py-2 text-sm">{aviso}</motion.p>}
      </AnimatePresence>
      <LayoutGroup>
        <div className="grid flex-1 grid-cols-[repeat(3,minmax(260px,1fr))] items-stretch gap-4">
          {COLUMNAS.map((c) => {
            // Lo que ya entró al stock y está pagado terminó su recorrido: sale del tablero.
            const suyas = lista.filter((t) => columnaDe(t.estado) === c.id && !(t.estado === "recibido" && t.porStockear === 0 && saldoDe(t) <= 0));
            return (
              <section key={c.id} ref={(el) => { columnas.current[c.id] = el ?? undefined; }} aria-label={c.titulo}
                className={cn("flex min-h-[420px] flex-col gap-3 rounded-card bg-wash p-3 transition-shadow duration-200", sobre === c.id && "shadow-[inset_0_0_0_2px_#c2410c]")}>
                <header className="px-1">
                  <h2 className="flex items-center gap-2 font-semibold"><i className={cn("size-2 rounded-full", c.color)} />{c.titulo}<span className="rounded-full bg-white px-2 text-xs font-medium tabular-nums">{suyas.length}</span></h2>
                  <p className="text-xs text-ink-40">{c.ayuda}</p>
                </header>
                {suyas.map((t) => (
                  <Pieza key={t.id} t={t} empresa={empresa} puedeEscribir={puedeEscribir}
                    onStockeado={() => setLista((l) => l.map((x) => (x.id === t.id ? { ...x, porStockear: 0 } : x)))}
                    onSobre={(i) => setSobre(columnaEn(i))}
                    onSoltar={(i) => { setSobre(null); const d = columnaEn(i); if (d) void mover(t, d); }}
                    onAvanzar={(d) => void mover(t, d)} onEliminar={() => { setErrorBorrar(null); setBorrar(t); }} />
                ))}
                {suyas.length === 0 && <p className="grid flex-1 place-items-center rounded-xl border-2 border-dashed border-line p-6 text-center text-sm text-ink-40">{c.id === "proceso" ? "Sin pedidos en negociación." : "Arrastrá un pedido acá."}</p>}
              </section>
            );
          })}
        </div>
      </LayoutGroup>

      <AnimatePresence>
        {borrar && <EliminarPedido key={borrar.id} titulo={`¿Eliminar el pedido #${String(borrar.numero).padStart(5, "0")}?`} pendiente={borrando} error={errorBorrar}
          detalle={[borrar.estado === "recibido" ? "Lo que entró al stock se descuenta." : "", borrar.estado !== "borrador" && saldoDe(borrar) > 0 ? "La deuda pendiente se anula." : "", pagado(borrar) > 0 ? `Los ${formatPesos(pagado(borrar))} ya pagados quedan registrados.` : "", "El pedido queda como anulado, con su historial."].filter(Boolean).join(" ")}
          onCancel={cerrarBorrado} onConfirm={() => eliminar(borrar)} />}
      </AnimatePresence>
      <Drawer open={!!despacho} onClose={() => setDespacho(null)} title="¿El proveedor ya despachó?" subtitle={despacho ? `#${String(despacho.numero).padStart(5, "0")}` : undefined} width={440}>
        {despacho && <Despacho envio={despacho.envio} onCancel={() => setDespacho(null)} onConfirm={(v) => despachar(despacho, v)} />}
      </Drawer>
      <Drawer open={!!recepcion} onClose={() => setRecepcion(null)} title="Recibir mercadería" subtitle={recepcion ? `#${String(recepcion.t.numero).padStart(5, "0")}` : ""}>
        {recepcion && <Recepcion pedidoId={recepcion.t.id} items={recepcion.items} onCancel={() => setRecepcion(null)} onDone={() => { setRecepcion(null); router.refresh(); }} />}
      </Drawer>
    </>
  );
}

function Pieza({ t, empresa, puedeEscribir, onSobre, onSoltar, onAvanzar, onStockeado, onEliminar }: {
  t: Tarjeta; empresa: string; puedeEscribir: boolean;
  onSobre: (i: PanInfo) => void; onSoltar: (i: PanInfo) => void; onAvanzar: (d: Columna) => void; onStockeado: () => void; onEliminar: () => void;
}) {
  const controles = useDragControls();
  const columna = columnaDe(t.estado);
  const movible = puedeEscribir && columna !== "recibido";
  const [panel, setPanel] = useState<"costos" | "pago" | null>(null);
  const alternar = (p: "costos" | "pago") => setPanel((v) => (v === p ? null : p));
  const yaPagado = pagado(t), saldo = saldoDe(t);
  const { anclaRef, pos, abierto, abrir, cerrar } = usePopover(PLANTILLAS.length * 36 + 12);
  const numero = numeroWhatsApp(t.telefono);
  const router = useRouter();
  const [enviando, setEnviando] = useState(false);
  const [errorStock, setErrorStock] = useState<string | null>(null);
  // Llegó: se puede cargar al stock aunque falte pagar. El pago avisa, no bloquea.
  const listo = columna === "recibido" && t.porStockear > 0 && puedeEscribir;
  const mandarAStock = async (boton: HTMLElement) => {
    setErrorStock(null);
    const tarjeta = boton.closest("article")?.firstElementChild as HTMLElement | null;
    if (saldo > 0 && !(await confirmar({ titulo: "Vas a sumar mercadería sin pagar", mensaje: `Faltan ${formatPesos(saldo)}. Entra igual y en Stock queda marcada como pendiente de pago.`, confirmar: "Enviar igual" }))) return;
    setEnviando(true);
    const r = await enviarAControl(t.id);
    if (!r.ok) { setErrorStock(r.error); setEnviando(false); return; }
    if (tarjeta) { tarjeta.dataset.itemPedido = t.items.join(" · "); await lanzar("/control", [tarjeta]);
      // El lanzamiento deja el original atenuado; acá la tarjeta puede quedarse (si hay deuda).
      tarjeta.getAnimations().forEach((a) => a.cancel());
    }
    onStockeado(); router.refresh();
  };
  // Ya pasó a control pero falta pagar: se queda en la columna, marcada en amarillo.
  const debe = columna === "recibido" && t.porStockear === 0 && saldo > 0;
  const datos = { numero: t.numero, contacto: t.contacto, empresa, total: t.total, items: t.items };
  // Todas del mismo ancho, ícono arriba: no saltan de renglón en pantallas angostas.
  const boton = "flex h-12 min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg bg-wash text-[11px] font-medium text-ink-60 transition-colors hover:bg-black/[.07] hover:text-ink aria-expanded:bg-[#1c1917] aria-expanded:text-white";
  const estado = estadoDePago(t);

  return (
    <motion.article layoutId={t.id} layout drag={movible} dragControls={controles} dragListener={false} dragSnapToOrigin dragElastic={0.9}
      transition={debe ? { ...REBOTE, boxShadow: { duration: 2.2, repeat: Infinity, ease: "easeInOut" } } : listo ? { ...REBOTE, scale: { duration: 2.2, repeat: Infinity, ease: "easeInOut" }, boxShadow: { duration: 2.2, repeat: Infinity, ease: "easeInOut" } } : REBOTE} dragTransition={{ bounceStiffness: 500, bounceDamping: 20 }}
      initial={{ opacity: 0, scale: 0.9 }}
      animate={debe ? { opacity: 1, scale: 1, boxShadow: ["0 0 0 0px rgba(234,179,8,.15), 0 0 0px 0px rgba(234,179,8,0)", "0 0 0 4px rgba(234,179,8,.35), 0 0 22px 6px rgba(234,179,8,.45)", "0 0 0 0px rgba(234,179,8,.15), 0 0 0px 0px rgba(234,179,8,0)"] } : listo ? { opacity: 1, scale: [1, 1.015, 1], boxShadow: ["0 0 0 0px rgba(22,163,74,.0)", "0 0 0 6px rgba(22,163,74,.28)", "0 0 0 0px rgba(22,163,74,.0)"] } : { opacity: 1, scale: 1, boxShadow: "0 1px 2px rgba(0,0,0,.05)" }}
      whileDrag={{ scale: 1.05, rotate: 2.5, zIndex: 50, boxShadow: "0 24px 48px -12px rgba(28,25,23,.35)" }}
      onDrag={(_, i) => onSobre(i)} onDragEnd={(_, i) => onSoltar(i)}
      className={cn("relative rounded-xl border bg-white shadow-sm", debe ? "border-2 border-[#eab308]" : listo ? "border-[#16a34a]" : "border-black/[.06]")}>
      <div onPointerDown={(e) => movible && controles.start(e)} className={cn("select-none p-3", movible && "cursor-grab touch-none active:cursor-grabbing")}>
        <div className="flex items-center gap-2 text-xs text-ink-40">
          {movible && <GripVertical className="-ml-1 size-4" />}
          <span className="font-medium tabular-nums">#{String(t.numero).padStart(5, "0")}</span>
          <span className="ml-auto">{fechaCorta(t.fecha)}</span>
          {puedeEscribir && <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={onEliminar} aria-label={`Eliminar pedido ${t.numero}`} title="Eliminar pedido"
            className="-my-1 -mr-1 grid size-6 flex-none place-items-center rounded-md text-ink-40 hover:bg-snow-red hover:text-[#c0392b]"><X className="size-3.5" /></button>}
        </div>
        <div className="mt-1 flex items-center gap-2">
          <p className="min-w-0 flex-1 truncate font-semibold">{t.proveedor}</p>
          <span className={cn("flex-none rounded-full px-2 py-0.5 text-[11px] font-semibold", estado.cls)}>{estado.titulo}</span>
        </div>
        <p className="truncate text-xs text-ink-60">{t.items.join(" · ")}</p>
        {/* Qué compone el importe, y abajo en grande lo que falta pagar: baja con cada movimiento. */}
        <dl className="mt-2 space-y-0.5 text-xs tabular-nums">
          <div className="flex"><dt className="text-ink-60">Valor pedido</dt><dd className="ml-auto font-medium">{formatPesos(Math.round((t.total - t.envio - t.otros) * 100) / 100)}</dd></div>
          <div className="flex items-center text-[#9a3412]"><dt className="flex items-center gap-1"><Truck className="size-3.5" /> Costo de envío</dt>
            <dd className="ml-auto font-medium">{t.envio > 0 ? formatPesos(t.envio) : columna === "proceso" ? "A confirmar" : formatPesos(0)}</dd></div>
          {t.otros > 0 && <div className="flex"><dt className="text-ink-60">Otros cargos</dt><dd className="ml-auto font-medium">{formatPesos(t.otros)}</dd></div>}
          {yaPagado > 0 && <>
            <div className="flex border-t border-line pt-1"><dt className="text-ink-60">Total</dt><dd className="ml-auto font-medium">{formatPesos(t.total)}</dd></div>
            <div className="flex text-[#15803d]"><dt>Ya pagado</dt><dd className="ml-auto font-medium">− {formatPesos(yaPagado)}</dd></div>
          </>}
        </dl>
        <p className="mt-1.5 flex items-baseline border-t border-line pt-1.5">
          <span className="text-xs font-medium text-ink-60">{yaPagado <= 0 ? "Total" : saldo > 0 ? "Falta pagar" : saldo < 0 ? "A favor" : "Saldo"}</span>
          <motion.span key={saldo} initial={{ scale: 1.25, color: "#c2410c" }} animate={{ scale: 1, color: saldo <= 0 ? "#15803d" : "#1c1917" }} transition={REBOTE} className="ml-auto inline-block origin-right text-lg font-semibold tabular-nums">
            {saldo === 0 ? "Pagado" : formatPesos(Math.abs(saldo))}</motion.span>
        </p>
        {yaPagado > 0 && (
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-wash" role="img" aria-label={`Pagado ${formatARS(yaPagado)} de ${formatARS(t.total)}`}>
            <motion.span initial={{ width: 0 }} animate={{ width: `${Math.min(100, (yaPagado / (t.total || 1)) * 100)}%` }} transition={REBOTE} className="block h-full rounded-full bg-[#16a34a]" />
          </div>
        )}
        {t.movimientos.length > 0 && <div className="mt-1.5 flex items-center gap-2 text-[11px]">
          <ChipsPago motivo={t.movimientos[t.movimientos.length - 1].motivo} />
          <span className="ml-auto flex-none text-ink-40">{fechaCorta(t.movimientos[t.movimientos.length - 1].fecha)}</span>
        </div>}
        {t.usd && t.usd.saldo > 0 && <p className="mt-1.5 text-right text-xs text-ink-60">Faltan {formatUsd(t.usd.saldo)} · pesos estimados</p>}
        {columna === "recibido" && saldo > 0 && !debe && <p className="mt-2 rounded-md bg-snow-red px-2 py-1 text-xs font-medium text-[#c0392b]">⚠ Recibido con saldo pendiente</p>}
      </div>

      <div className="space-y-1.5 border-t border-line p-2">
        <div className="grid auto-cols-fr grid-flow-col gap-1.5">
          {columna !== "recibido" && numero && <button ref={(el) => { anclaRef.current = el; }} type="button" aria-haspopup="menu" aria-expanded={abierto} onClick={() => (abierto ? cerrar() : abrir())} className={boton + " !text-[#15803d] aria-expanded:!text-white"}><MessageCircle className="size-4" /> WhatsApp</button>}
          {columna === "proceso" && puedeEscribir && <button type="button" onClick={() => alternar("costos")} aria-expanded={panel === "costos"} title="Envío y otros costos" className={boton}><Truck className="size-4" /> Costos</button>}
          {(puedeEscribir || yaPagado > 0) && <button type="button" onClick={() => alternar("pago")} aria-expanded={panel === "pago"} title={puedeEscribir && saldo > 0 ? "Registrar pago" : "Ver pagos"} className={boton}><Banknote className="size-4" /> {puedeEscribir && saldo > 0 ? "Pagar" : "Pagos"}</button>}
          <Link href={`/pedidos/${t.id}`} className={boton}><Eye className="size-4" /> Ver</Link>
        </div>
        {movible && <button type="button" onClick={() => onAvanzar(columna === "proceso" ? "camino" : "recibido")} className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-line bg-white text-xs font-semibold transition-colors hover:border-[#c2410c] hover:text-[#c2410c]">
          {columna === "proceso" ? <><Truck className="size-4" /> Marcar en camino</> : <><PackageCheck className="size-4" /> Recibir mercadería</>}
        </button>}
      </div>

      {listo && (
        <div className="border-t border-line p-2">
          <motion.button type="button" disabled={enviando} onClick={(e) => void mandarAStock(e.currentTarget)} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.95 }}
            className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#16a34a] text-sm font-semibold text-white shadow-[0_6px_16px_rgba(22,163,74,.35)] disabled:opacity-60">
            <ClipboardCheck className="size-4" /> {enviando ? "Enviando…" : "Enviar a control de calidad"}
          </motion.button>
          {errorStock && <p role="alert" className="mt-1 text-xs text-[#c0392b]">{errorStock}</p>}
        </div>
      )}
      {debe && <div role="status" className="border-t border-[#eab308] bg-[#fef9c3] px-3 py-2 text-xs text-[#713f12]">
        <p className="flex items-center gap-1.5 font-semibold"><Check className="size-3.5" /> Ya está en control de calidad</p>
        <p className="mt-0.5">Sigue acá porque falta pagar <b className="tabular-nums">{formatPesos(saldo)}</b>. Al pagarlo sale del tablero.</p>
      </div>}

      <AnimatePresence initial={false}>
        {panel === "costos" && columna === "proceso" && <Costos key="costos" t={t} onListo={() => setPanel(null)} />}
        {panel === "pago" && <Pagos key="pago" t={t} puedeEscribir={puedeEscribir} />}
      </AnimatePresence>

      <AnimatePresence>
        {abierto && pos && numero && (
          <Panel pos={pos} role="menu" minWidth={240}>
            {PLANTILLAS.map((p) => (
              <a key={p.id} role="menuitem" href={enlaceWhatsApp(numero, p.texto(datos))} target="_blank" rel="noopener noreferrer" onClick={cerrar}
                className="flex h-9 items-center rounded-lg px-2.5 text-sm hover:bg-[#c2410c]/[.08]">{p.titulo}</a>
            ))}
          </Panel>
        )}
      </AnimatePresence>
    </motion.article>
  );
}

function Costos({ t, onListo }: { t: Tarjeta; onListo: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [envio, setEnvio] = useState(numeroAPesos(t.envio));
  const [otros, setOtros] = useState(numeroAPesos(t.otros));
  const [error, setError] = useState<string | null>(null);
  const guardar = (e: React.FormEvent) => {
    e.preventDefault(); setError(null);
    const a = pesosANumero(envio), b = pesosANumero(otros);
    if (Number.isNaN(a) || Number.isNaN(b)) { setError("Hay un número mal escrito."); return; }
    start(async () => {
      const r = await guardarCostosEnvio(t.id, a, b);
      if (!r.ok) { setError(r.error); return; }
      router.refresh(); onListo();
    });
  };
  return (
    <motion.form onSubmit={guardar} initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
      <div className="space-y-2 border-t border-line p-3">
        {([["Envío", envio, setEnvio], ["Otros cargos", otros, setOtros]] as const).map(([l, v, set]) => (
          <label key={l} className="flex items-center justify-between gap-3 text-sm">{l}
            <InputPesos value={v} onChange={set} className="h-8 w-32" />
          </label>
        ))}
        {error && <p role="alert" className="text-xs text-[#c0392b]">{error}</p>}
        <button type="submit" disabled={pending} className={btnPrimary + " h-8 w-full justify-center text-xs"}>{pending ? "Guardando…" : "Guardar costos"}</button>
      </div>
    </motion.form>
  );
}

function Pagos({ t, puedeEscribir }: { t: Tarjeta; puedeEscribir: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [motivos, setMotivos] = useState<string[]>(["", ""]); // uno por grupo
  const [nota, setNota] = useState<string | null>(null);
  const [monto, setMonto] = useState("");
  const [error, setError] = useState<string | null>(null);
  const cot = useCotizacion();
  const chip = "h-7 rounded-full border border-line px-2.5 text-xs font-medium text-ink-60 transition-colors hover:border-ink-40 aria-pressed:border-[#1c1917] aria-pressed:bg-[#1c1917] aria-pressed:text-white";
  // En dólares el saldo en pesos depende de la cotización de este pago.
  const saldo = t.usd && cot.valor ? Math.round((t.usd.restoArs + t.usd.saldo * cot.valor) * 100) / 100 : saldoDe(t);
  const guardar = (e: React.FormEvent) => {
    e.preventDefault(); setError(null);
    const n = pesosANumero(monto);
    if (!(n > 0)) { setError("Ingresá un monto mayor a cero."); return; }
    if (t.usd && !cot.valor) { setError("Cargá la cotización del dólar."); return; }
    if (n > saldo + (t.usd ? 1 : 0)) { setError(`El saldo es ${formatARS(saldo)}: no se puede pagar de más.`); return; }
    start(async () => {
      // El tipo sale del monto; el detalle es opcional.
      const tipo = ESTADOS_PAGO[n >= saldo - (t.usd ? 1 : 0.005) ? "total" : "parcial"].titulo;
      const r = await registrarPago(t.id, n, [tipo, ...motivos, nota?.trim()].filter(Boolean).join(" · ").slice(0, 300), t.usd ? cot.valor! : undefined);
      if (!r.ok) { setError(r.error); return; }
      setMotivos(["", ""]); setNota(null); setMonto(""); router.refresh();
    });
  };
  const anular = async (m: Tarjeta["movimientos"][number]) => {
    if (!(await confirmar({ titulo: "¿Anular este movimiento?", mensaje: `${m.motivo} · ${formatARS(m.monto)}. El saldo vuelve a sumarse y queda registrado en el historial.`, confirmar: "Anular movimiento", peligro: true }))) return;
    start(async () => { const r = await anularMovimiento(t.id, m.id); if (!r.ok) setError(r.error); router.refresh(); });
  };
  return (
    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
      <div className="space-y-2 border-t border-line p-3">
        <ul className="space-y-1">
          <AnimatePresence initial={false}>
            {t.movimientos.map((m) => (
              <motion.li key={m.id} initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 24 }} className="flex items-center gap-2 rounded-lg bg-wash px-2 py-1.5 text-xs">
                <span className="min-w-0 flex-1"><ChipsPago motivo={m.motivo} /><span className="text-ink-40">{fechaCorta(m.fecha)}</span></span>
                <span className="font-semibold tabular-nums text-[#15803d]">{formatARS(m.monto)}</span>
                {puedeEscribir && <button type="button" disabled={pending} onClick={() => void anular(m)} aria-label={`Anular ${m.motivo}`} className="grid size-6 place-items-center rounded-md text-ink-40 hover:bg-snow-red hover:text-[#c0392b]"><X className="size-3.5" /></button>}
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
        {t.movimientos.length === 0 && <p className="text-xs text-ink-40">Sin movimientos todavía.</p>}
        {puedeEscribir && saldo > 0 && (
          <form onSubmit={guardar} className="space-y-2">
            <div role="group" aria-label="Tipo de pago" className="grid grid-cols-2 gap-1.5">
              {([["total", numeroAPesos(saldo)], ["parcial", ""]] as const).map(([k, valor]) => {
                const n = pesosANumero(monto), activo = n > 0 && (n >= saldo - (t.usd ? 1 : 0.005) ? "total" : "parcial") === k;
                return <button key={k} type="button" aria-pressed={activo} onClick={(e) => { setMonto(valor); setError(null); if (!valor) e.currentTarget.form?.querySelector<HTMLInputElement>('[aria-label="Monto pagado"]')?.focus(); }}
                  className={cn("h-8 rounded-lg text-xs font-semibold transition-shadow", ESTADOS_PAGO[k].cls, activo && "ring-2 ring-current")}>{ESTADOS_PAGO[k].titulo}</button>;
              })}
            </div>
            {MOTIVOS.map((grupo, g) => (
              <div key={g} role="group" aria-label={g ? "Medio de pago" : "Motivo"} className="flex flex-wrap gap-1">
                {grupo.map((m) => <button key={m} type="button" aria-pressed={motivos[g] === m} onClick={() => setMotivos((x) => x.map((v, i) => (i === g ? (v === m ? "" : m) : v)))} className={chip}>{m}</button>)}
                {g === 1 && <button type="button" aria-pressed={nota !== null} onClick={() => setNota((v) => (v === null ? "" : null))} className={chip}>+ Nota</button>}
              </div>
            ))}
            {nota !== null && <input autoFocus aria-label="Nota del pago" placeholder="Nota corta…" maxLength={200} value={nota} onChange={(e) => setNota(e.target.value)} className={inputCls + " h-8 text-sm"} />}
            {t.usd && <><CampoCotizacion c={cot} /><p className="text-xs text-ink-60">Saldo a este dólar: <b className="tabular-nums">{formatARS(saldo)}</b></p></>}
            <div className="flex gap-2">
              <InputPesos aria-label="Monto pagado" value={monto} onChange={setMonto} className="h-9 text-base" />
              <button type="submit" disabled={pending} className={btnPrimary + " h-8 flex-none px-3 text-xs"}>{pending ? "Guardando…" : "Registrar"}</button>
            </div>
          </form>
        )}
        {error && <p role="alert" className="text-xs text-[#c0392b]">{error}</p>}
      </div>
    </motion.div>
  );
}
