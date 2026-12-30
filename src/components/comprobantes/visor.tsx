"use client";
import { AnimatePresence, motion } from "motion/react";
import { Banknote, Camera, ClipboardList, Download, FileText, Receipt, TriangleAlert, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { comprasDelProveedor, devolucionDe, legajoDe, type CompraConDocs, type Devuelto, type Legajo } from "@/app/(app)/cuentas/comprobantes";
import { prepararSubida, registrarDocumento } from "@/app/(app)/proveedores/archivos-actions";
import { armarOrden } from "@/components/pedidos/orden-pdf";
import { paraIA } from "@/components/proveedores/cargar-comprobante";
import { Trabajando } from "@/components/ui/zona-carga";
import { comprimir } from "@/lib/comprimir";
import { carpetaDevolucion, carpetaPago, cotejarRecibo, type Chip, type TipoChip } from "@/lib/orden-pago";
import { formatPesos } from "@/lib/pesos";
import { createClient } from "@/lib/supabase/client";
import { abrirComprobantes, cerrarComprobantes, useVisor, type Abrir } from "@/lib/visor-store";
import { cn } from "@/lib/utils";
import { armarOrdenPago } from "./orden-pago-pdf";

export const TIPOS_CHIP = {
  pedido: { titulo: "Orden de pedido", icono: ClipboardList },
  factura: { titulo: "Factura", icono: FileText },
  pago: { titulo: "Orden de pago", icono: Banknote },
  recibo: { titulo: "Comprobante de pago", icono: Receipt },
  devolucion: { titulo: "Nota de crédito", icono: Receipt },
} as const;

/** Los íconos de cada importe: qué lo respalda y qué falta. Tocar uno lo abre. */
export function Chips({ chips, onAbrir }: { chips: Chip[]; onAbrir: (t: TipoChip) => void }) {
  return (
    <div className="flex flex-wrap gap-1">
      {chips.map((c) => {
        const { titulo, icono: Icono } = TIPOS_CHIP[c.tipo];
        const falta = !!c.faltan;
        return (
          <button key={c.tipo} type="button" onClick={() => onAbrir(c.tipo)} title={falta ? `Falta ${titulo.toLowerCase()}` : `Ver ${titulo.toLowerCase()}`}
            className={cn("inline-flex h-7 items-center gap-1 rounded-full border px-2 text-[11px] font-semibold transition-colors", falta ? "border-[#d97706] bg-[#fef3c7] text-[#92400e] hover:bg-[#fde68a]" : "border-line bg-white text-ink-60 hover:border-ink-40 hover:text-ink")}>
            <Icono className="size-3.5" />{falta ? `Falta ${c.tipo === "devolucion" ? "nota de crédito" : "recibo"}${c.faltan! > 1 ? ` · ${c.faltan}` : ""}` : `${titulo}${c.cuantos > 1 ? ` · ${c.cuantos}` : ""}`}
          </button>
        );
      })}
    </div>
  );
}

/** Visor flotante: el comprobante se ve en el medio, sin salir de la pantalla. Se monta una sola vez y se abre con `abrirComprobantes`. */
export function VisorHost() {
  const abrir = useVisor();
  useEffect(() => {
    if (!abrir) return;
    // En captura: Escape cierra el visor y no también el panel que quedó detrás.
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); cerrarComprobantes(); } };
    window.addEventListener("keydown", tecla, true);
    return () => window.removeEventListener("keydown", tecla, true);
  }, [abrir]);
  if (typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>
      {abrir && (
        <div key="visor" className="fixed inset-0 z-[200] grid place-items-center p-3 sm:p-6">
          <motion.div aria-hidden initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={cerrarComprobantes} className="absolute inset-0 bg-ink/40 backdrop-blur-[4px]" />
          <motion.div role="dialog" aria-modal="true" aria-label="Comprobantes" initial={{ opacity: 0, scale: 0.92, y: 24 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96 }} transition={{ type: "spring", stiffness: 360, damping: 28 }}
            className="relative flex h-full max-h-[860px] w-full max-w-[820px] flex-col overflow-hidden rounded-3xl bg-white shadow-[0_32px_96px_rgba(28,25,23,.35)]">
            {abrir.devolucionId ? <Devolucion key={abrir.devolucionId} id={abrir.devolucionId} /> : <Contenido key={`${abrir.pedidoId}-${abrir.pagoId}`} abrir={abrir} />}
          </motion.div>
        </div>
      )}
    </AnimatePresence>, document.body);
}

function Contenido({ abrir }: { abrir: Abrir }) {
  const [legajo, setLegajo] = useState<Legajo | null | undefined>(undefined);
  const [tipo, setTipo] = useState<TipoChip>(abrir.tipo);
  const [i, setI] = useState(0);
  const cargar = useCallback(() => legajoDe(abrir.pedidoId ?? null, abrir.pagoId ?? null).then(setLegajo).catch(() => setLegajo(null)), [abrir.pedidoId, abrir.pagoId]);
  useEffect(() => { void cargar(); }, [cargar]);

  const pestanas = legajo ? (Object.keys(TIPOS_CHIP) as TipoChip[]).filter((t) => t !== "devolucion" && (t === "pedido" ? legajo.pedido : t === "factura" ? legajo.facturas.length : legajo.pagos.length)) : [];
  const lista = !legajo ? [] : tipo === "factura" ? legajo.facturas.map((f) => f.nombre) : tipo === "pago" || tipo === "recibo" ? legajo.pagos.map((p) => `${p.numero} · ${formatPesos(p.monto)}`) : [];
  const k = Math.min(i, Math.max(0, lista.length - 1));

  return (
    <>
      <div className="flex items-start gap-2 border-b border-line p-3">
        <div role="tablist" className="flex min-w-0 flex-1 flex-wrap gap-1">
          {pestanas.map((t) => {
            const Icono = TIPOS_CHIP[t].icono;
            return <button key={t} type="button" role="tab" aria-selected={tipo === t} onClick={() => { setTipo(t); setI(0); }} className={cn("inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium", tipo === t ? "bg-ink text-white" : "text-ink-60 hover:bg-wash")}><Icono className="size-4" />{TIPOS_CHIP[t].titulo}</button>;
          })}
        </div>
        <button type="button" onClick={cerrarComprobantes} aria-label="Cerrar" className="grid size-9 flex-none place-items-center rounded-lg text-ink-60 hover:bg-wash"><X className="size-5" /></button>
      </div>
      {lista.length > 1 && (
        <div className="flex flex-wrap gap-1.5 border-b border-line px-3 py-2">
          {lista.map((n, j) => <button key={n + j} type="button" aria-pressed={k === j} onClick={() => setI(j)} className={cn("h-7 rounded-full px-3 text-xs font-medium", k === j ? "bg-[#c2410c] text-white" : "bg-wash text-ink-60")}>{n}</button>)}
        </div>
      )}
      <div className="flex min-h-0 flex-1 flex-col gap-2 p-3">
        {legajo === undefined ? <Trabajando mensajes={["Buscando los comprobantes…", "Armando el documento…", "Ya casi está…"]} />
          : !legajo ? <p className="m-auto text-ink-60">No pudimos abrir los comprobantes.</p>
          : tipo === "pedido" && legajo.pedido ? <Generado key="pedido" nombre={`orden-de-pedido-${legajo.pedido.numero}`} armar={() => armarOrden(legajo.pedido!)} />
          : tipo === "pago" && legajo.pagos[k] ? <Generado key={legajo.pagos[k].id} nombre={`orden-de-pago-${legajo.pagos[k].numero}`} armar={() => armarOrdenPago(legajo, legajo.pagos[k])} />
          : tipo === "factura" && legajo.facturas[k] ? <Archivos archivos={legajo.facturas[k].archivos} vacio="Esta factura se cargó sin archivo." />
          : tipo === "recibo" && legajo.pagos[k] ? (
            <>
              <Archivos key={legajo.pagos[k].id} archivos={legajo.pagos[k].recibos} vacio="Este pago todavía no tiene comprobante (recibo, transferencia o ticket)." />
              {legajo.puedeEscribir && !legajo.pagos[k].anulado && <SubirRecibo key={`s-${legajo.pagos[k].id}`} proveedorId={legajo.proveedor.id} carpeta={carpetaPago(legajo.pagos[k].id)} nombre={`Recibo OP ${legajo.pagos[k].numero}`} esperado={legajo.pagos[k]} que="el pago" onListo={cargar} />}
            </>
          ) : <p className="m-auto text-ink-60">No hay nada cargado acá todavía.</p>}
      </div>
    </>
  );
}

function Marco({ url, mime, nombre }: { url: string; mime: string | null; nombre: string }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      {mime?.startsWith("image/")
        // eslint-disable-next-line @next/next/no-img-element -- enlace temporal y firmado
        ? <div className="min-h-0 flex-1 overflow-auto rounded-xl bg-wash"><img src={url} alt={nombre} className="mx-auto max-w-full" /></div>
        : <iframe src={url} title={nombre} className="min-h-0 w-full flex-1 rounded-xl border border-line" />}
      <a href={url} target="_blank" rel="noreferrer" download={nombre} className="inline-flex items-center gap-1.5 self-end text-xs font-semibold text-[#c2410c] hover:underline"><Download className="size-3.5" /> Abrir o descargar</a>
    </div>
  );
}

function Generado({ nombre, armar }: { nombre: string; armar: () => Promise<{ output: (t: "blob") => Blob }> }) {
  const [url, setUrl] = useState<string | null>(null);
  const crear = useRef(armar);
  useEffect(() => {
    let vivo = true, hecho = "";
    void crear.current().then((doc) => { if (!vivo) return; hecho = URL.createObjectURL(doc.output("blob")); setUrl(hecho); });
    return () => { vivo = false; if (hecho) URL.revokeObjectURL(hecho); };
  }, []);
  return url ? <Marco url={url} mime="application/pdf" nombre={`${nombre}.pdf`} /> : <Trabajando mensajes={["Armando el documento…"]} />;
}

function Archivos({ archivos, vacio }: { archivos: { id: string; nombre: string; mime: string | null; url: string }[]; vacio: string }) {
  const [i, setI] = useState(0);
  const a = archivos[Math.min(i, archivos.length - 1)];
  if (!a) return <p className="m-auto max-w-sm text-center text-ink-60">{vacio}</p>;
  return (
    <>
      {archivos.length > 1 && <div className="flex flex-wrap gap-1.5">{archivos.map((x, j) => <button key={x.id} type="button" onClick={() => setI(j)} className={cn("h-7 max-w-56 truncate rounded-full px-3 text-xs", a.id === x.id ? "bg-ink text-white" : "bg-wash text-ink-60")}>{x.nombre}</button>)}</div>}
      <Marco url={a.url} mime={a.mime} nombre={a.nombre} />
    </>
  );
}

/** El comprobante de la plata que nos devolvieron: se ve y se adjunta acá. */
function Devolucion({ id }: { id: string }) {
  const [dato, setDato] = useState<Devuelto | null | undefined>(undefined);
  const cargar = useCallback(() => devolucionDe(id).then(setDato).catch(() => setDato(null)), [id]);
  useEffect(() => { void cargar(); }, [cargar]);
  return (
    <>
      <div className="flex items-start gap-2 border-b border-line p-3">
        <div className="min-w-0 flex-1">
          <p className="font-semibold">Nota de crédito{dato ? ` · ${formatPesos(dato.monto)}` : ""}</p>
          {dato && <p className="truncate text-xs text-ink-40">{dato.detalle}</p>}
        </div>
        <button type="button" onClick={cerrarComprobantes} aria-label="Cerrar" className="grid size-9 flex-none place-items-center rounded-lg text-ink-60 hover:bg-wash"><X className="size-5" /></button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-2 p-3">
        {dato === undefined ? <Trabajando mensajes={["Buscando el comprobante…"]} />
          : !dato ? <p className="m-auto text-ink-60">No pudimos abrir la devolución.</p>
          : <>
            <Archivos archivos={dato.archivos} vacio="Todavía no se adjuntó la nota de crédito del proveedor." />
            {dato.puedeEscribir && <SubirRecibo proveedorId={dato.proveedorId} carpeta={carpetaDevolucion(id)} nombre="Nota de crédito" tipoDoc="nota_credito" boton="Subir nota de crédito" esperado={dato} que="la devolución" onListo={cargar} />}
          </>}
      </div>
    </>
  );
}

/** Sube el recibo, la IA lee importe y fecha y avisa si no coinciden con el pago. */
function SubirRecibo({ proveedorId, carpeta, nombre, esperado, que, onListo, boton = "Subir recibo o comprobante", tipoDoc = "comprobante_pago" }: { tipoDoc?: string; boton?: string; proveedorId: string; carpeta: string; nombre: string; esperado: { monto: number; fecha: string | null }; que: string; onListo: () => Promise<void> }) {
  const router = useRouter();
  const [ocupado, setOcupado] = useState(false);
  const [avisos, setAvisos] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  async function subir(original: File) {
    setOcupado(true); setError(null); setAvisos([]);
    try {
      const file = await comprimir(original);
      if (file.size > 10 * 1024 * 1024) throw new Error("El archivo supera los 10 MB.");
      // La lectura ayuda a controlar; si falla, el recibo se guarda igual.
      const leido = await paraIA(file).then(async (envio) => {
        const fd = new FormData(); fd.set("archivo", envio);
        const r = await fetch("/api/comprobantes/leer", { method: "POST", body: fd });
        return r.ok ? (await r.json()).datos as { total: number | null; fecha: string | null } : null;
      }).catch(() => null);
      const prep = await prepararSubida(proveedorId, file.name, carpeta);
      if (!prep.ok || !prep.path) throw new Error(prep.message);
      const sb = createClient();
      const { error: e } = await sb.storage.from("proveedores-docs").upload(prep.path, file, { contentType: file.type || undefined });
      if (e) throw new Error("No se pudo subir el archivo.");
      const reg = await registrarDocumento({ proveedorId, path: prep.path, nombre: `${nombre} · ${file.name}`, tipo: tipoDoc, mime: file.type, tamano: file.size, fecha: leido?.fecha ?? esperado.fecha ?? "" });
      if (!reg.ok) { await sb.storage.from("proveedores-docs").remove([prep.path]); throw new Error(reg.message); }
      setAvisos(leido ? cotejarRecibo(leido, { monto: esperado.monto, fecha: esperado.fecha }, que) : ["Se guardó, pero la IA no pudo leerlo: controlalo a ojo."]);
      await onListo();
      router.refresh();
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "No se pudo subir el archivo.");
    } finally { setOcupado(false); }
  }

  return (
    <div className="space-y-2">
      {avisos.map((a) => <p key={a} role="alert" className="flex gap-2 rounded-lg border border-[#d97706] bg-[#fef3c7] px-3 py-2 text-sm text-[#92400e]"><TriangleAlert className="mt-0.5 size-4 flex-none" />{a}</p>)}
      {error && <p role="alert" className="text-sm text-[#c0392b]">{error}</p>}
      {ocupado ? <Trabajando mensajes={["Leyendo el comprobante…", "Cotejando importe y fecha…", "Guardándolo con el pago…"]} />
        : <button type="button" onClick={() => input.current?.click()} className="inline-flex h-10 items-center gap-2 rounded-lg bg-ink px-4 text-sm font-semibold text-white"><Camera className="size-4" /> {boton}</button>}
      <input ref={input} type="file" accept="image/*,application/pdf" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void subir(f); }} />
    </div>
  );
}

/** En el legajo del proveedor: cada compra con su orden de pedido, factura, órdenes de pago y recibos. */
export function ComprasDelProveedor({ proveedorId, activa }: { proveedorId: string; activa: boolean }) {
  const [compras, setCompras] = useState<CompraConDocs[]>([]);
  const abierto = useVisor();
  // Se relee al entrar y al cerrar el visor (puede haberse subido un recibo).
  useEffect(() => { if (activa && !abierto) void comprasDelProveedor(proveedorId).then(setCompras); }, [proveedorId, activa, abierto]);
  if (!compras.length) return null;
  return (
    <section>
      <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-ink-40">Compras y pagos</h3>
      <ul className="space-y-2">
        {compras.map((c) => (
          <li key={c.pedidoId} className="rounded-xl border border-line bg-white p-3">
            <p className="mb-2 flex items-center justify-between gap-2 text-sm"><span className="font-medium">Orden #{String(c.numero).padStart(5, "0")} <span className="text-xs font-normal text-ink-40">· {c.fecha.split("-").reverse().join("/")}</span></span><span className="tabular-nums">{formatPesos(c.total)}</span></p>
            <Chips chips={c.chips} onAbrir={(tipo) => abrirComprobantes({ pedidoId: c.pedidoId, tipo })} />
          </li>
        ))}
      </ul>
    </section>
  );
}
