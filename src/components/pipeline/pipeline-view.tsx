"use client";
import { AnimatePresence, LayoutGroup, motion, useDragControls, useMotionValue, useSpring, useTransform, type MotionValue, type PanInfo } from "motion/react";
import { Banknote, Check, ChevronDown, ClipboardCheck, Eye, GripVertical, MessageCircle, PackageCheck, Plus, TriangleAlert, Truck, Undo2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useRef, useState, useTransition } from "react";
import { anularMovimiento, despacharPedido, eliminarPedido, enviarAControl, guardarCostosEnvio, itemsPedido, registrarPago } from "@/app/(app)/pedidos/actions";
import { EliminarPedido } from "./eliminar-pedido";
import { Despacho } from "@/components/pedidos/despacho";
import { Recepcion } from "@/components/pedidos/recepcion";
import { Volver } from "@/components/pedidos/volver";
import { CampoCotizacion, useCotizacion } from "@/components/ui/campo-cotizacion";
import { partesPago } from "@/lib/partes-pago";
import { formatUsd } from "@/lib/use-dolar";
import { Checkbox } from "@/components/ui/checkbox";
import { Drawer } from "@/components/ui/drawer";
import { inputCls } from "@/components/ui/fields";
import { InputPesos, numeroAPesos, pesosANumero } from "@/components/ui/input-pesos";
import { foto, lanzar } from "@/components/shell/proyectil";
import { Chips } from "@/components/comprobantes/visor";
import { abrirComprobantes } from "@/lib/visor-store";
import { PageHeader, btnGhost, btnPrimary } from "@/components/ui/page";
import { Panel, usePopover } from "@/components/ui/popover";
import { confirmar } from "@/lib/confirmar";
import { fechaCorta, formatARS } from "@/lib/format";
import { formatPesos } from "@/lib/pesos";
import { diasEntre, enDias, hoyAR } from "@/lib/fechas";
import { cn } from "@/lib/utils";
import type { ReglaDolar } from "@/lib/regla-dolar";
import { LineaPago } from "./linea-pago";
import { PLANTILLAS, enlaceWhatsApp, numeroWhatsApp } from "./plantillas";

export type Tarjeta = {
  id: string; numero: number; fecha: string; estado: string; total: number; envio: number; otros: number;
  proveedorId: string; proveedor: string; contacto: string; telefono: string | null; items: string[];
  movimientos: { id: string; monto: number; motivo: string; fecha: string; recibo: boolean }[];
  porStockear: number;
  despacho: string | null; llegada: string | null; correcciones: number;
  usd: { saldo: number; restoArs: number } | null;
  marcas: string[];
  dolar: ReglaDolar;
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
function ChipsPago({ motivo, saldado, conTipo = true }: { motivo: string; saldado: boolean; conTipo?: boolean }) {
  const partes = partesPago(motivo, saldado, conTipo);
  return (
    <span className="flex flex-wrap items-center gap-1" title={partes.join(" · ")}>
      {partes.map((parte, i) => {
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
/** Lo recibido solo se mueve (hacia atrás) mientras no haya salido a control. */
const seMueve = (t: Tarjeta) => columnaDe(t.estado) !== "recibido" || t.porStockear > 0;
const anterior = (c: Columna): Columna | null => (c === "recibido" ? "camino" : c === "camino" ? "proceso" : null);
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
  // De a uno se pregunta el envío o las cantidades; en lote, los que necesitan respuesta hacen fila.
  const [colaDespacho, setColaDespacho] = useState<Tarjeta[]>([]);
  const despacho = colaDespacho[0] ?? null;
  const despachar = (pedidos: { t: Tarjeta; envio: number; fecha: string }[]) => {
    if (!pedidos.length) return;
    const nuevos = new Map(pedidos.map((p) => [p.t.id, p]));
    setLista((l) => l.map((x) => { const n = nuevos.get(x.id); return n ? { ...x, estado: "en_camino", envio: n.envio, despacho: n.fecha, total: x.total - x.envio + n.envio } : x; }));
    start(async () => {
      const fallos: string[] = [];
      for (const { t, envio, fecha } of pedidos) {
        const r = await despacharPedido(t.id, envio, fecha);
        if (!r.ok) { setLista((l) => l.map((x) => (x.id === t.id ? t : x))); fallos.push(`#${t.numero}: ${r.error}`); }
      }
      if (fallos.length) setAviso(fallos.join(" · "));
      router.refresh();
    });
  };
  const [recepcion, setRecepcion] = useState<{ t: Tarjeta; items: ItemsRecepcion; resto: Tarjeta[] } | null>(null);
  const recibirSiguiente = async ([t, ...resto]: Tarjeta[]) => {
    if (!t) { setRecepcion(null); return; }
    const items = await itemsPedido(t.id);
    if (!items.length) { setRecepcion(null); setAviso("No pudimos leer los productos del pedido."); return; }
    setRecepcion({ t, items, resto });
  };

  // --- selección, tarjetas compactas y arrastre en grupo ---
  const [elegidos, setElegidos] = useState<Set<string>>(new Set());
  const [abiertas, setAbiertas] = useState<Set<string>>(new Set()); // por defecto, todas colapsadas
  const [arrastrando, setArrastrando] = useState<string | null>(null);
  const mx = useMotionValue(0), my = useMotionValue(0);
  const [lazo, setLazo] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const movibles = puedeEscribir ? lista.filter(seMueve) : [];
  const [volver, setVolver] = useState<Tarjeta[]>([]);
  const seleccion = movibles.filter((t) => elegidos.has(t.id));
  const marcar = (ids: string[], si: boolean) => setElegidos((v) => { const n = new Set(v); ids.forEach((id) => (si ? n.add(id) : n.delete(id))); return n; });
  const todasCompactas = lista.every((t) => !abiertas.has(t.id));

  /** Con el mouse, arrastrar sobre el fondo dibuja un recuadro que elige las tarjetas que toca. */
  const empezarLazo = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse" || e.button !== 0 || !puedeEscribir || (e.target as HTMLElement).closest("article, button, a, input, label")) return;
    const x0 = e.clientX, y0 = e.clientY, base = e.shiftKey || e.metaKey || e.ctrlKey ? elegidos : new Set<string>();
    e.preventDefault();
    setElegidos(new Set(base));
    const mover = (ev: PointerEvent) => {
      const x = Math.min(x0, ev.clientX), y = Math.min(y0, ev.clientY), w = Math.abs(ev.clientX - x0), h = Math.abs(ev.clientY - y0);
      setLazo({ x, y, w, h });
      const tocadas = [...document.querySelectorAll<HTMLElement>("[data-movible]")].filter((el) => { const r = el.getBoundingClientRect(); return r.left < x + w && r.right > x && r.top < y + h && r.bottom > y; });
      setElegidos(new Set([...base, ...tocadas.map((el) => el.dataset.movible!)]));
    };
    const soltar = () => { setLazo(null); removeEventListener("pointermove", mover); removeEventListener("pointerup", soltar); removeEventListener("pointercancel", soltar); };
    addEventListener("pointermove", mover); addEventListener("pointerup", soltar); addEventListener("pointercancel", soltar);
  };
  const columnas = useRef<Partial<Record<Columna, HTMLElement>>>({});

  const columnaEn = ({ point }: PanInfo): Columna | null => {
    const x = point.x - window.scrollX, y = point.y - window.scrollY;
    return COLUMNAS.find((c) => { const r = columnas.current[c.id]?.getBoundingClientRect(); return r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; })?.id ?? null;
  };

  const mover = (pedidos: Tarjeta[], destino: Columna) => {
    const otros = pedidos.filter((t) => columnaDe(t.estado) !== destino);
    if (!otros.length) return;
    setAviso(null);
    // Hacia atrás: de a un paso y con justificación.
    const atras = otros.filter((t) => anterior(columnaDe(t.estado)) === destino);
    if (atras.length) { setElegidos(new Set()); setVolver(atras); return; }
    const desde: Columna | null = destino === "camino" ? "proceso" : destino === "recibido" ? "camino" : null;
    const van = otros.filter((t) => columnaDe(t.estado) === desde);
    const quedan = otros.length - van.length;
    if (quedan) {
      const motivo = destino === "recibido" ? "Primero tiene que pasar por «En camino»." : "Para atrás se va de a un paso.";
      setAviso(pedidos.length > 1 ? `${quedan} no se ${quedan === 1 ? "movió" : "movieron"}. ${motivo}` : motivo);
    }
    if (!van.length) return;
    setElegidos(new Set());
    if (destino === "camino") {
      // Cada uno pide la fecha real de despacho; el envío ya cargado viene puesto.
      setColaDespacho(van);
    } else void recibirSiguiente(van);
  };

  return (
    <>
      <PageHeader title="Pipeline" subtitle="Arrastrá cada pedido a medida que avanza"
        action={<div className="flex items-center gap-2">
          <button type="button" onClick={() => setAbiertas(todasCompactas ? new Set(lista.map((t) => t.id)) : new Set())} className={btnGhost}>{todasCompactas ? "Expandir todas" : "Compactar todas"}</button>
          {puedeEscribir && <Link href="/pedidos/nuevo" className={btnPrimary}><Plus className="size-4" /> Nuevo pedido</Link>}
        </div>} />
      <AnimatePresence>
        {aviso && <motion.p key={aviso} role="alert" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="rounded-xl bg-snow-yellow px-4 py-2 text-sm">{aviso}</motion.p>}
      </AnimatePresence>
      <LayoutGroup>
        <div onPointerDown={empezarLazo} className="grid flex-1 grid-cols-[repeat(3,minmax(260px,1fr))] items-stretch gap-4">
          {COLUMNAS.map((c) => {
            // Lo que ya entró al stock y está pagado terminó su recorrido: sale del tablero.
            const suyas = lista.filter((t) => columnaDe(t.estado) === c.id && !(t.estado === "recibido" && t.porStockear === 0 && saldoDe(t) <= 0 && !t.marcas.length));
            return (
              <section key={c.id} ref={(el) => { columnas.current[c.id] = el ?? undefined; }} aria-label={c.titulo}
                className={cn("flex min-h-[420px] flex-col gap-3 rounded-card bg-wash p-3 transition-shadow duration-200", sobre === c.id && "shadow-[inset_0_0_0_2px_#c2410c]")}>
                <header className="px-1">
                  <h2 className="flex items-center gap-2 font-semibold">{puedeEscribir && c.id !== "recibido" && suyas.length > 0 && <Checkbox aria-label={`Seleccionar todos los de ${c.titulo}`} checked={suyas.every((t) => elegidos.has(t.id))} onChange={(si) => marcar(suyas.map((t) => t.id), si)} />}<i className={cn("size-2 rounded-full", c.color)} />{c.titulo}<span className="rounded-full bg-white px-2 text-xs font-medium tabular-nums">{suyas.length}</span></h2>
                  <p className="text-xs text-ink-40">{c.ayuda}</p>
                </header>
                {suyas.map((t) => (
                  <Pieza key={t.id} t={t} empresa={empresa} puedeEscribir={puedeEscribir}
                    elegida={elegidos.has(t.id)} onElegir={(si) => marcar([t.id], si)}
                    compacta={!abiertas.has(t.id)} onCompactar={() => setAbiertas((v) => { const n = new Set(v); if (!n.delete(t.id)) n.add(t.id); return n; })}
                    sigue={arrastrando !== null && arrastrando !== t.id && elegidos.has(arrastrando) && elegidos.has(t.id)} mx={mx} my={my}
                    enGrupo={arrastrando === t.id && elegidos.has(t.id) ? seleccion.length : 0}
                    onStockeado={() => setLista((l) => l.map((x) => (x.id === t.id ? { ...x, porStockear: 0 } : x)))}
                    onSobre={(i) => { setArrastrando(t.id); setSobre(columnaEn(i)); if (elegidos.has(t.id)) { mx.set(i.offset.x); my.set(i.offset.y); } }}
                    onSoltar={(i) => { setSobre(null); setArrastrando(null); mx.set(0); my.set(0); const d = columnaEn(i); if (d) mover(elegidos.has(t.id) ? seleccion : [t], d); }}
                    onAvanzar={(d) => mover([t], d)} onEliminar={() => { setErrorBorrar(null); setBorrar(t); }} />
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
      <Drawer open={!!despacho} onClose={() => setColaDespacho([])} title="¿El proveedor ya despachó?" subtitle={despacho ? `#${String(despacho.numero).padStart(5, "0")} · ${despacho.proveedor}${colaDespacho.length > 1 ? ` · quedan ${colaDespacho.length}` : ""}` : undefined} width={440}>
        {despacho && <Despacho key={despacho.id} pedidoId={despacho.id} pedido={despacho.fecha} envio={despacho.envio} onCancel={() => setColaDespacho([])} onConfirm={(v, fecha) => { despachar([{ t: despacho, envio: v, fecha }]); setColaDespacho((c) => c.slice(1)); }} />}
      </Drawer>
      <Drawer open={!!recepcion} onClose={() => setRecepcion(null)} title="Recibir mercadería" subtitle={recepcion ? `#${String(recepcion.t.numero).padStart(5, "0")} · ${recepcion.t.proveedor}${recepcion.resto.length ? ` · después quedan ${recepcion.resto.length}` : ""}` : ""}>
        {recepcion && <Recepcion key={recepcion.t.id} pedidoId={recepcion.t.id} desde={recepcion.t.despacho ?? recepcion.t.fecha} items={recepcion.items} onCancel={() => setRecepcion(null)} onDone={() => { router.refresh(); void recibirSiguiente(recepcion.resto); }} />}
      </Drawer>

      <Drawer open={volver.length > 0} onClose={() => setVolver([])} title="Volver un paso atrás" width={460}>
        {volver.length > 0 && <Volver key={volver.map((t) => t.id).join()} pedidos={volver} onCancel={() => setVolver([])} onDone={() => { setVolver([]); router.refresh(); }} />}
      </Drawer>

      <AnimatePresence>
        {seleccion.length > 0 && !arrastrando && (
          <motion.div initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 80, opacity: 0 }} transition={REBOTE} role="toolbar" aria-label="Pedidos seleccionados"
            className="fixed inset-x-0 bottom-6 z-40 mx-auto flex w-fit items-center gap-2 rounded-2xl bg-[#1c1917] p-2 pl-4 text-sm text-white shadow-2xl">
            <span className="mr-2" role="status"><b className="tabular-nums">{seleccion.length}</b> {seleccion.length === 1 ? "seleccionado" : "seleccionados"}</span>
            {(["camino", "recibido"] as const).map((d) => {
              const n = seleccion.filter((t) => columnaDe(t.estado) === (d === "camino" ? "proceso" : "camino")).length;
              return n > 0 && <button key={d} type="button" onClick={() => mover(seleccion.filter((t) => columnaDe(t.estado) === (d === "camino" ? "proceso" : "camino")), d)} className="flex h-9 items-center gap-1.5 rounded-lg bg-white px-3 font-semibold text-[#1c1917]">
                {d === "camino" ? <><Truck className="size-4" /> Marcar en camino ({n})</> : <><PackageCheck className="size-4" /> Recibir ({n})</>}</button>;
            })}
            {seleccion.some((t) => anterior(columnaDe(t.estado))) && <button type="button" onClick={() => { setVolver(seleccion.filter((t) => anterior(columnaDe(t.estado)))); setElegidos(new Set()); }} className="flex h-9 items-center gap-1.5 rounded-lg bg-[#c0392b] px-3 font-semibold"><Undo2 className="size-4" /> Volver un paso ({seleccion.filter((t) => anterior(columnaDe(t.estado))).length})</button>}
            <button type="button" onClick={() => setElegidos(new Set())} className="h-9 rounded-lg px-3 text-white/70 hover:bg-white/10">Desmarcar</button>
          </motion.div>
        )}
      </AnimatePresence>
      {lazo && <div aria-hidden className="pointer-events-none fixed z-50 rounded-md border border-[#c2410c] bg-[#c2410c]/10" style={{ left: lazo.x, top: lazo.y, width: lazo.w, height: lazo.h }} />}
    </>
  );
}

function Pieza({ t, empresa, puedeEscribir, elegida, onElegir, compacta, onCompactar, sigue, mx, my, enGrupo, onSobre, onSoltar, onAvanzar, onStockeado, onEliminar }: {
  t: Tarjeta; empresa: string; puedeEscribir: boolean;
  elegida: boolean; onElegir: (si: boolean) => void; compacta: boolean; onCompactar: () => void;
  sigue: boolean; mx: MotionValue<number>; my: MotionValue<number>; enGrupo: number;
  onSobre: (i: PanInfo) => void; onSoltar: (i: PanInfo) => void; onAvanzar: (d: Columna) => void; onStockeado: () => void; onEliminar: () => void;
}) {
  const controles = useDragControls();
  const apoyo = useRef({ x: 0, y: 0 }); // para distinguir un clic de un arrastre
  // Las demás elegidas van detrás de la que se arrastra, con resorte: llegan un instante después y rebotan al soltar.
  const resorte = { stiffness: 420, damping: 28, mass: 0.7 };
  const sx = useSpring(useTransform(mx, (v) => (sigue ? v : 0)), resorte), sy = useSpring(useTransform(my, (v) => (sigue ? v : 0)), resorte);
  const columna = columnaDe(t.estado);
  const movible = puedeEscribir && seMueve(t);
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
    const origen = tarjeta ? foto(tarjeta, t.items.join(" · ")) : null;
    const r = await enviarAControl(t.id);
    if (!r.ok) { setErrorStock(r.error); setEnviando(false); return; }
    if (origen) await lanzar("/control", [origen]);
    onStockeado(); router.refresh();
  };
  // Ya pasó a control pero falta pagar: se queda en la columna, marcada en amarillo.
  const debe = columna === "recibido" && t.porStockear === 0 && saldo > 0;
  const datos = { numero: t.numero, contacto: t.contacto, empresa, total: t.total, items: t.items };
  // Todas del mismo ancho, ícono arriba: no saltan de renglón en pantallas angostas.
  const boton = "flex h-12 min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg bg-wash text-[11px] font-medium text-ink-60 transition-colors hover:bg-black/[.07] hover:text-ink aria-expanded:bg-[#1c1917] aria-expanded:text-white";
  const estado = estadoDePago(t);

  return (
    <motion.div style={{ x: sx, y: sy }} className={cn(sigue && "relative z-40")}>
    <motion.article data-movible={movible ? t.id : undefined} layoutId={t.id} layout="position" drag={movible} dragControls={controles} dragListener={false} dragSnapToOrigin dragElastic={0.9}
      transition={debe ? { ...REBOTE, boxShadow: { duration: 2.2, repeat: Infinity, ease: "easeInOut" } } : listo ? { ...REBOTE, scale: { duration: 2.2, repeat: Infinity, ease: "easeInOut" }, boxShadow: { duration: 2.2, repeat: Infinity, ease: "easeInOut" } } : REBOTE} dragTransition={{ bounceStiffness: 500, bounceDamping: 20 }}
      initial={{ opacity: 0, scale: 0.9 }}
      animate={debe ? { opacity: 1, scale: 1, boxShadow: ["0 0 0 0px rgba(234,179,8,.15), 0 0 0px 0px rgba(234,179,8,0)", "0 0 0 4px rgba(234,179,8,.35), 0 0 22px 6px rgba(234,179,8,.45)", "0 0 0 0px rgba(234,179,8,.15), 0 0 0px 0px rgba(234,179,8,0)"] } : listo ? { opacity: 1, scale: [1, 1.015, 1], boxShadow: ["0 0 0 0px rgba(22,163,74,.0)", "0 0 0 6px rgba(22,163,74,.28)", "0 0 0 0px rgba(22,163,74,.0)"] } : { opacity: 1, scale: 1, boxShadow: "0 1px 2px rgba(0,0,0,.05)" }}
      whileDrag={{ scale: 1.05, rotate: 2.5, zIndex: 50, boxShadow: "0 24px 48px -12px rgba(28,25,23,.35)" }}
      onDrag={(_, i) => onSobre(i)} onDragEnd={(_, i) => onSoltar(i)}
      className={cn("relative rounded-xl border bg-white shadow-sm", elegida && "outline-2 outline-offset-2 outline-[#c2410c]", debe ? "border-2 border-[#eab308]" : listo ? "border-[#16a34a]" : "border-black/[.06]")}>
      {enGrupo > 1 && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={REBOTE} className="absolute -right-3 -top-3 z-10 grid size-8 place-items-center rounded-full bg-[#c2410c] text-sm font-bold text-white shadow-lg">{enGrupo}</motion.span>}
      <div onPointerDown={(e) => { apoyo.current = { x: e.clientX, y: e.clientY }; if (!movible) return; if (e.metaKey || e.ctrlKey || e.shiftKey) { onElegir(!elegida); return; } controles.start(e); }}
        onClick={(e) => {
          // Un clic (sin arrastrar) sobre la tarjeta abre el detalle; botones y casilleros hacen lo suyo.
          if (e.metaKey || e.ctrlKey || e.shiftKey || (e.target as HTMLElement).closest("button, a, input, label")) return;
          if (Math.hypot(e.clientX - apoyo.current.x, e.clientY - apoyo.current.y) < 5) router.push(`/pedidos/${t.id}`);
        }} className={cn("cursor-pointer select-none p-3", movible && "touch-none active:cursor-grabbing")}>
        <div className="flex items-center gap-2 text-xs text-ink-40">
          {movible && <><GripVertical className="-ml-1 size-4" /><span onPointerDown={(e) => e.stopPropagation()} className="grid"><Checkbox aria-label={`Seleccionar pedido ${t.numero}`} checked={elegida} onChange={onElegir} /></span></>}
          <span className="font-medium tabular-nums">#{String(t.numero).padStart(5, "0")}</span>
          <span className="ml-auto">{fechaCorta(t.fecha)}</span>
          <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={onCompactar} aria-expanded={!compacta} aria-label={`${compacta ? "Expandir" : "Compactar"} pedido ${t.numero}`} title={compacta ? "Expandir" : "Compactar"}
            className="-my-1 grid size-6 flex-none place-items-center rounded-md text-ink-40 hover:bg-black/5"><ChevronDown className={cn("size-4 transition-transform duration-300", !compacta && "rotate-180")} /></button>
          {puedeEscribir && <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={onEliminar} aria-label={`Eliminar pedido ${t.numero}`} title="Eliminar pedido"
            className="-my-1 -mr-1 grid size-6 flex-none place-items-center rounded-md text-ink-40 hover:bg-snow-red hover:text-[#c0392b]"><X className="size-3.5" /></button>}
        </div>
        <div className="mt-1 flex items-center gap-2">
          <p className="min-w-0 flex-1 truncate font-semibold">{t.proveedor}</p>
          <span className={cn("flex-none rounded-full px-2 py-0.5 text-[11px] font-semibold", estado.cls)}>{estado.titulo}</span>
        </div>
        <p className="truncate text-xs text-ink-60">{t.items.join(" · ")}</p>
        {t.marcas.length > 0 && <p className="mt-1.5 flex flex-wrap gap-1">{t.marcas.map((m) => <span key={m} className="rounded-full bg-[#e5ecf6] px-2 py-0.5 text-[11px] font-semibold text-[#1d4ed8]">{m}</span>)}</p>}
        {t.correcciones > 0 && <p className="mt-1.5 flex w-fit items-center gap-1 rounded-full bg-snow-red px-2 py-0.5 text-[11px] font-semibold text-[#c0392b]" title="El historial del pedido dice qué se cambió y por qué"><TriangleAlert className="size-3" /> Movimiento corregido</p>}
        {!compacta && columna === "camino" && t.despacho && <p className="mt-1 text-xs font-medium text-[#854d0e]">Salió el {fechaCorta(t.despacho)}{diasEntre(t.despacho, hoyAR()) > 0 && ` · hace ${enDias(diasEntre(t.despacho, hoyAR()))}`}</p>}
        {columna === "recibido" && t.llegada && (!compacta || t.llegada < t.fecha) && <p className="mt-2 flex items-center gap-1.5 rounded-lg border border-[#c0392b]/40 bg-snow-red px-2 py-1.5 text-xs font-semibold text-[#c0392b]">
          <TriangleAlert className="size-4 flex-none" />
          {t.llegada < t.fecha ? "Llegada anterior al pedido: revisá las fechas" : `Llegó el ${fechaCorta(t.llegada)} · ${t.llegada === t.fecha ? "el mismo día" : `tardó ${enDias(diasEntre(t.fecha, t.llegada))}`}`}
        </p>}
        {compacta && <p className="mt-1 flex items-baseline gap-2 tabular-nums">
          <span className="text-base font-semibold">{formatPesos(t.total)}</span>
          {yaPagado > 0 && <span className={cn("ml-auto text-xs font-medium", saldo > 0 ? "text-[#9a3412]" : "text-[#15803d]")}>{saldo > 0 ? `Falta ${formatPesos(saldo)}` : "Pagado"}</span>}
        </p>}
        <Plegable abierta={!compacta}>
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
          <ChipsPago motivo={t.movimientos[t.movimientos.length - 1].motivo} saldado={saldo <= 0} conTipo={false} />
          {t.movimientos.some((m) => !m.recibo) && <span className="flex-none rounded-full bg-[#fef3c7] px-2 py-0.5 font-semibold text-[#92400e]">Falta recibo</span>}
          <span className="ml-auto flex-none text-ink-40">{fechaCorta(t.movimientos[t.movimientos.length - 1].fecha)}</span>
        </div>}
        {t.usd && t.usd.saldo > 0 && <p className="mt-1.5 text-right text-xs text-ink-60">Faltan {formatUsd(t.usd.saldo)} · pesos estimados</p>}
        {columna === "recibido" && saldo > 0 && !debe && <p className="mt-2 rounded-md bg-snow-red px-2 py-1 text-xs font-medium text-[#c0392b]">⚠ Recibido con saldo pendiente</p>}
        </Plegable>
      </div>

      <Plegable abierta={!compacta}>

      <div className="space-y-1.5 border-t border-line p-2">
        <div className="grid auto-cols-fr grid-flow-col gap-1.5">
          {columna !== "recibido" && numero && <button ref={(el) => { anclaRef.current = el; }} type="button" aria-haspopup="menu" aria-expanded={abierto} onClick={() => (abierto ? cerrar() : abrir())} className={boton + " !text-[#15803d] aria-expanded:!text-white"}><MessageCircle className="size-4" /> WhatsApp</button>}
          {columna === "proceso" && puedeEscribir && <button type="button" onClick={() => alternar("costos")} aria-expanded={panel === "costos"} title="Envío y otros costos" className={boton}><Truck className="size-4" /> Costos</button>}
          {(puedeEscribir || yaPagado > 0) && <button type="button" onClick={() => alternar("pago")} aria-expanded={panel === "pago"} title={puedeEscribir && saldo > 0 ? "Registrar pago" : "Ver pagos"} className={boton}><Banknote className="size-4" /> {puedeEscribir && saldo > 0 ? "Pagar" : "Pagos"}</button>}
          <Link href={`/pedidos/${t.id}`} className={boton}><Eye className="size-4" /> Ver</Link>
        </div>
        {movible && columna !== "recibido" && <button type="button" onClick={() => onAvanzar(columna === "proceso" ? "camino" : "recibido")} className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-line bg-white text-xs font-semibold transition-colors hover:border-[#c2410c] hover:text-[#c2410c]">
          {columna === "proceso" ? <><Truck className="size-4" /> Marcar en camino</> : <><PackageCheck className="size-4" /> Recibir mercadería</>}
        </button>}
        {movible && columna !== "proceso" && <button type="button" onClick={() => onAvanzar(anterior(columna)!)} className="flex h-7 w-full items-center justify-center gap-1.5 rounded-lg text-[11px] font-medium text-ink-40 transition-colors hover:bg-snow-red hover:text-[#c0392b]">
          <Undo2 className="size-3.5" /> Volver a {columna === "recibido" ? "En camino" : "En proceso"}
        </button>}
      </div>

      </Plegable>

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
        <p className="flex items-center gap-1.5 font-semibold"><Check className="size-3.5" /> {compacta ? "En control · falta pagar" : "Ya está en control de calidad"}</p>
        {!compacta && <p className="mt-0.5">Sigue acá porque falta pagar <b className="tabular-nums">{formatPesos(saldo)}</b>. Al pagarlo sale del tablero.</p>}
      </div>}

      <AnimatePresence initial={false}>
        {!compacta && panel === "costos" && columna === "proceso" && <Costos key="costos" t={t} onListo={() => setPanel(null)} />}
        {!compacta && panel === "pago" && <Pagos key="pago" t={t} puedeEscribir={puedeEscribir} />}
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
    </motion.div>
  );
}

function Plegable({ abierta, children }: { abierta: boolean; children: React.ReactNode }) {
  return (
    <AnimatePresence initial={false}>
      {abierta && <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ height: { duration: 0.4, ease: [0.32, 0.72, 0, 1] }, opacity: { duration: 0.25 } }} className="overflow-hidden">{children}</motion.div>}
    </AnimatePresence>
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
  const cot = useCotizacion(t.dolar);
  const chip = "h-7 rounded-full border border-line px-2.5 text-xs font-medium text-ink-60 transition-colors hover:border-ink-40 aria-pressed:border-[#1c1917] aria-pressed:bg-[#1c1917] aria-pressed:text-white";
  // En dólares el saldo en pesos depende de la cotización de este pago.
  const saldo = t.usd && cot.valor ? Math.round((t.usd.restoArs + t.usd.saldo * cot.valor) * 100) / 100 : saldoDe(t);
  const guardar = (e: React.FormEvent) => {
    e.preventDefault(); setError(null);
    const n = pesosANumero(monto);
    if (!(n > 0)) { setError("Ingresá un monto mayor a cero."); return; }
    if (t.usd && !cot.valor) { setError("Cargá la cotización del dólar."); return; }
    if (n > saldo + (t.usd ? 1 : 0)) { setError(`El saldo es ${formatARS(saldo)}: no se puede pagar de más.`); return; }
    const panel = e.currentTarget as HTMLElement;
    start(async () => {
      // El tipo sale del monto; el detalle es opcional.
      const tipo = ESTADOS_PAGO[n >= saldo - (t.usd ? 1 : 0.005) ? "total" : "parcial"].titulo;
      const r = await registrarPago(t.id, n, [tipo, ...motivos, nota?.trim()].filter(Boolean).join(" · ").slice(0, 300), t.usd ? cot.valor! : undefined);
      if (!r.ok) { setError(r.error); return; }
      setMotivos(["", ""]); setNota(null); setMonto("");
      // La orden de pago se hace sola: vuela a Cuentas corrientes y se abre.
      panel.dataset.itemPedido = `Orden de pago · ${formatARS(n)}`;
      await lanzar("/cuentas", [panel]);
      panel.getAnimations().forEach((a) => a.cancel());
      if (r.pagoId) abrirComprobantes({ pedidoId: t.id, pagoId: r.pagoId, tipo: "pago" });
      router.refresh();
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
                <span className="min-w-0 flex-1"><ChipsPago motivo={m.motivo} saldado={saldo <= 0} /><span className="text-ink-40">{fechaCorta(m.fecha)}</span><span className="mt-1 block"><Chips chips={[{ tipo: "pago", cuantos: 1 }, { tipo: "recibo", cuantos: m.recibo ? 1 : 0, faltan: m.recibo ? 0 : 1 }]} onAbrir={(tipo) => abrirComprobantes({ pedidoId: t.id, pagoId: m.id, tipo })} /></span></span>
                <span className="font-semibold tabular-nums text-[#15803d]">{formatARS(m.monto)}</span>
                {puedeEscribir && <button type="button" disabled={pending} onClick={() => void anular(m)} aria-label={`Anular ${m.motivo}`} className="grid size-6 place-items-center rounded-md text-ink-40 hover:bg-snow-red hover:text-[#c0392b]"><X className="size-3.5" /></button>}
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
        {t.movimientos.length === 0 && <p className="text-xs text-ink-40">Sin movimientos todavía.</p>}
        {puedeEscribir && saldo > 0 && (
          <form onSubmit={guardar} className="space-y-2">
            {/* En dólares los pagos anteriores fueron a otra cotización: el porcentaje es de lo que falta. */}
            <LineaPago pagado={t.usd ? 0 : pagado(t)} saldo={saldo} monto={pesosANumero(monto) || 0} etiqueta={t.usd ? "del saldo" : pagado(t) > 0 ? "del total, con lo ya pagado" : "del total"} onChange={(v) => { setMonto(v); setError(null); }} />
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
              <button type="submit" disabled={pending} className={btnPrimary + " h-8 flex-none px-3 text-xs"}>{pending ? "Guardando…" : "Pagar"}</button>
            </div>
          </form>
        )}
        {error && <p role="alert" className="text-xs text-[#c0392b]">{error}</p>}
      </div>
    </motion.div>
  );
}
