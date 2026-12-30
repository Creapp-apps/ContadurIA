"use client";
import { motion } from "motion/react";
import { FileCheck2, FileUp, Loader2 } from "lucide-react";
import { useRef, useState } from "react";
import { adjuntarComprobante, prepararComprobante, quitarComprobante, verComprobante } from "@/app/(app)/pedidos/despacho-actions";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/ui/date-picker";
import { inputCls } from "@/components/ui/fields";
import { InputMask } from "@/components/ui/input-mask";
import { InputPesos, numeroAPesos, pesosANumero } from "@/components/ui/input-pesos";
import { btnGhost, btnPrimary } from "@/components/ui/page";
import { comprimir } from "@/lib/comprimir";
import { avisar, confirmar } from "@/lib/confirmar";
import { SIN_DATOS, type ComprobanteDespacho, type DatosDespacho } from "@/lib/despacho";
import { desdeElPedido, hoyAR } from "@/lib/fechas";
import { fechaCorta } from "@/lib/format";
import { formatPesos } from "@/lib/pesos";
import { createClient } from "@/lib/supabase/client";

type Props = {
  pedidoId: string; fechaPedido: string; actual: ComprobanteDespacho | null; puedeEscribir: boolean;
  /** Envío cargado hoy en el pedido, para mostrar si el papel dice otra cosa. */
  envio: number;
  /** false cuando el pedido ya se recibió y el envío no se puede cambiar. */
  costoEditable: boolean;
  onGuardado: (datos: DatosDespacho | null) => void;
};

/** Se sube el papel del transporte, se revisa lo leído y desde ahí manda sobre lo cargado a mano. */
export function ComprobanteDeDespacho({ pedidoId, fechaPedido, actual, envio, costoEditable, puedeEscribir, onGuardado }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [archivo, setArchivo] = useState<File | null>(null);
  const [leido, setLeido] = useState<DatosDespacho | null>(null);
  const [fecha, setFecha] = useState(""), [bultos, setBultos] = useState(""), [costo, setCosto] = useState(""), [transporte, setTransporte] = useState(""), [guia, setGuia] = useState("");
  const [usarCosto, setUsarCosto] = useState(true);
  const [estado, setEstado] = useState<"" | "leyendo" | "guardando">("");
  const [error, setError] = useState<string | null>(null);

  async function elegir(original: File) {
    setError(null); setEstado("leyendo");
    const file = await comprimir(original);
    let datos: DatosDespacho | null = null;
    try {
      const fd = new FormData(); fd.set("archivo", file);
      const r = await fetch("/api/despachos/leer", { method: "POST", body: fd });
      const j = await r.json();
      if (r.ok) datos = j.datos; else setError(`${j.message ?? "No se pudo leer."} Completá los datos mirando el papel.`);
    } catch { setError("No se pudo leer. Completá los datos mirando el papel."); }
    const d = datos ?? SIN_DATOS;
    setArchivo(file); setLeido(datos);
    setFecha(d.fecha ?? ""); setBultos(d.bultos == null ? "" : String(d.bultos)); setCosto(d.costo == null ? "" : numeroAPesos(d.costo)); setTransporte(d.transporte ?? ""); setGuia(d.guia ?? "");
    setEstado("");
  }

  const monto = costo ? pesosANumero(costo) : null;
  async function guardar() {
    if (!archivo || estado) return;
    setError(null); setEstado("guardando");
    try {
      const prep = await prepararComprobante(pedidoId, archivo.name);
      if (!prep.ok || !("path" in prep) || !prep.path) throw new Error(prep.message);
      const sb = createClient();
      const { error: e } = await sb.storage.from("proveedores-docs").upload(prep.path, archivo, { contentType: archivo.type || undefined });
      if (e) throw new Error("No se pudo subir el archivo.");
      const datos: DatosDespacho = { fecha: fecha || null, bultos: bultos ? Number(bultos) : null, costo: monto, transporte: transporte || null, guia: guia || null };
      const r = await adjuntarComprobante(pedidoId, { path: prep.path, nombre: archivo.name, mime: archivo.type, tamano: archivo.size }, datos, leido, usarCosto);
      if (!r.ok) { await sb.storage.from("proveedores-docs").remove([prep.path]); throw new Error(r.error); }
      setArchivo(null); onGuardado({ ...datos, costo: usarCosto ? datos.costo : null });
    } catch (e) { setError(e instanceof Error && e.message ? e.message : "Falló la conexión. Probá de nuevo."); }
    finally { setEstado(""); }
  }

  async function ver() {
    // La ventana se abre antes de esperar, para que el navegador no la bloquee.
    const v = window.open("", "_blank");
    const r = await verComprobante(pedidoId);
    if (r.ok && "url" in r && r.url && v) { v.opener = null; v.location.href = r.url; }
    else { v?.close(); await avisar("No se pudo abrir", r.message ?? "Probá de nuevo."); }
  }
  async function quitar() {
    if (!(await confirmar({ titulo: "¿Quitar el comprobante?", mensaje: "La fecha queda como está y se puede volver a corregir a mano. El archivo sigue en los documentos del proveedor.", confirmar: "Quitar", peligro: true }))) return;
    const r = await quitarComprobante(pedidoId);
    if (r.ok) onGuardado(null); else setError(r.error);
  }

  const elegirArchivo = <input ref={input} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void elegir(f); }} />;
  const campo = "mt-1 block text-xs text-ink-60";

  if (archivo) return (
    // Sin <form>: vive dentro de otros formularios.
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-2 rounded-xl bg-wash p-3 text-sm" onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); void guardar(); } }}>
      <p className="font-medium">Revisá que coincida con el papel</p>
      <p className="truncate text-xs text-ink-40">{archivo.name}</p>
      <div className="grid grid-cols-2 gap-2">
        <div className={campo}>Fecha de despacho *<DatePicker aria-label="Fecha del comprobante" value={fecha} onChange={setFecha} min={desdeElPedido(fechaPedido)} max={hoyAR()} minEstricto avisoMin="El despacho no puede ser anterior a la fecha del pedido" className="mt-1 h-9 text-sm text-ink" /></div>
        <label className={campo}>Costo del envío<InputPesos value={costo} onChange={setCosto} className="mt-1 h-9 text-sm" /></label>
        <label className={campo}>Bultos<InputMask mascara="entero" value={bultos} onChange={(e) => setBultos(e.currentTarget.value.replace(/\D/g, ""))} className={inputCls + " mt-1 h-9 text-sm"} /></label>
        <label className={campo}>N° de guía<input value={guia} maxLength={80} onChange={(e) => setGuia(e.target.value)} className={inputCls + " mt-1 h-9 text-sm"} /></label>
        <label className={campo + " col-span-2"}>Transporte<input value={transporte} maxLength={80} onChange={(e) => setTransporte(e.target.value)} className={inputCls + " mt-1 h-9 text-sm"} /></label>
      </div>
      {monto != null && monto !== envio && (costoEditable
        ? <Checkbox className="items-center gap-2 text-xs" checked={usarCosto} onChange={setUsarCosto} label={`Usar ${formatPesos(monto)} como envío del pedido (hoy: ${formatPesos(envio)})`} />
        : <p role="alert" className="rounded-lg bg-snow-red px-2 py-1 text-xs font-medium text-[#c0392b]">El papel dice {formatPesos(monto)} y el pedido tiene {formatPesos(envio)}. Ya está recibido: el envío no se cambia.</p>)}
      {error && <p role="alert" className="text-xs text-[#c0392b]">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className={btnGhost + " h-9"} onClick={() => { setArchivo(null); setError(null); }}>Descartar</button>
        <button type="button" className={btnPrimary + " h-9 disabled:opacity-50"} disabled={!!estado || !fecha} onClick={() => void guardar()}>{estado === "guardando" ? "Guardando…" : "Guardar comprobante"}</button>
      </div>
    </motion.div>
  );

  return (
    <div className="space-y-2">
      {elegirArchivo}
      {actual?.fecha ? (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-snow-green px-3 py-2 text-xs">
          <FileCheck2 className="size-4 flex-none" />
          <span className="mr-auto"><b>Según comprobante:</b> {[`despacho ${fechaCorta(actual.fecha)}`, actual.bultos != null && `${actual.bultos} ${actual.bultos === 1 ? "bulto" : "bultos"}`, actual.costo != null && `envío ${formatPesos(actual.costo)}`, actual.transporte, actual.guia && `guía ${actual.guia}`].filter(Boolean).join(" · ")}</span>
          {actual.costo != null && actual.costo !== envio && <span className="w-full font-medium text-[#c0392b]">⚠ El pedido tiene cargado {formatPesos(envio)} de envío.</span>}
          <button type="button" className="rounded-md bg-white px-2 py-1" onClick={() => void ver()}>Ver</button>
          {puedeEscribir && <><button type="button" className="rounded-md bg-white px-2 py-1" onClick={() => input.current?.click()}>Cambiar</button><button type="button" className="rounded-md bg-white px-2 py-1 text-[#c0392b]" onClick={() => void quitar()}>Quitar</button></>}
        </div>
      ) : puedeEscribir && (
        <button type="button" disabled={!!estado} onClick={() => input.current?.click()} className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-line p-3 text-sm text-ink-60 transition-colors hover:border-[#c2410c] hover:text-[#c2410c] disabled:opacity-60">
          {estado ? <><Loader2 className="size-4 animate-spin" /> Leyendo el comprobante…</> : <><FileUp className="size-4" /> Subir comprobante del transporte (opcional)</>}
        </button>
      )}
      {error && <p role="alert" className="text-xs text-[#c0392b]">{error}</p>}
    </div>
  );
}
