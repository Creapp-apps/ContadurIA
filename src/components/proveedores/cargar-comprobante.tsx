"use client";
import { porCubrir, vincularNota, type PorCubrir } from "@/app/(app)/cuentas/actions";
import { comprimir } from "@/lib/comprimir";
import { motion } from "motion/react";
import { Camera, Check, FileUp, Plus, Sparkles, Trash2, TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { prepararSubida, registrarDocumento } from "@/app/(app)/proveedores/archivos-actions";
import { comprasSinFactura, vincularFactura } from "@/app/(app)/facturas/actions";
import { deudaDePedidos, guardarComprobante } from "@/app/(app)/proveedores/comprobantes-actions";
import { Checkbox } from "@/components/ui/checkbox";
import { DatePicker } from "@/components/ui/date-picker";
import { btnGhost, btnPrimary } from "@/components/ui/page";
import { Select } from "@/components/ui/select";
import { categoriaDocumento, nombreComprobante, otroEmisor, TIPOS_COMPROBANTE, type ComprobanteLeido, type ControlReceptor, type TipoComprobante } from "@/lib/comprobantes";
import { FACTURAS_LEGALES } from "@/lib/facturas";
import { formatPesos, parsePesos } from "@/lib/pesos";
import { CONDICIONES_IVA } from "@/lib/proveedor-schema";
import { sugerirCompra } from "@/lib/sugerir-compra";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

const MAX_ORIGINAL = 10 * 1024 * 1024, MAX_IA = 4 * 1024 * 1024, LADO = 2400;
const input = "h-10 w-full rounded-lg border border-line bg-white px-3 text-sm outline-none focus:ring-2 focus:ring-ink/10";
const celda = "h-9 w-full rounded-md border border-transparent bg-transparent px-2 outline-none hover:border-line focus:border-line focus:bg-white focus:ring-2 focus:ring-ink/10";

export type ProveedorOpcion = { id: string; nombre: string; cuit: string | null };
type Item = { id: string; codigo: string; descripcion: string; cantidad: string; unidad: string; precio_unitario: string; alicuota_iva: string; importe: string };
type Form = {
  proveedorId: string; nombre: string; cuit: string; condicion_iva: string; direccion: string;
  tipo: TipoComprobante; punto_venta: string; numero: string; fecha: string; vencimiento: string; cae: string;
  neto: string; iva: string; percepciones: string; otros: string; total: string;
  items: Item[]; deuda: boolean;
};

const plata = (n: number | null) => (n == null ? "" : formatPesos(n));
const cant = (n: number | null) => (n == null ? "" : n.toLocaleString("es-AR", { maximumFractionDigits: 3 }));
const aNumero = (v: string) => (v.trim() ? parsePesos(v) : null);
const itemVacio = (): Item => ({ id: crypto.randomUUID(), codigo: "", descripcion: "", cantidad: "", unidad: "", precio_unitario: "", alicuota_iva: "", importe: "" });

function desdeLectura(d: ComprobanteLeido, proveedorId: string): Form {
  return {
    proveedorId, nombre: d.emisor.nombre ?? "", cuit: d.emisor.cuit ?? "", condicion_iva: d.emisor.condicion_iva ?? "", direccion: d.emisor.direccion ?? "",
    tipo: d.tipo, punto_venta: d.punto_venta?.toString() ?? "", numero: d.numero?.toString() ?? "",
    fecha: d.fecha ?? "", vencimiento: d.fecha_vencimiento ?? "", cae: d.cae ?? "",
    neto: plata(d.neto), iva: plata(d.iva), percepciones: plata(d.percepciones), otros: plata(d.otros), total: plata(d.total),
    items: d.items.map((i) => ({ id: crypto.randomUUID(), codigo: i.codigo ?? "", descripcion: i.descripcion, cantidad: cant(i.cantidad), unidad: i.unidad ?? "", precio_unitario: plata(i.precio_unitario), alicuota_iva: cant(i.alicuota_iva), importe: plata(i.importe) })),
    deuda: false,
  };
}

/** Las fotos de celular superan el límite de la IA: se achican a JPEG antes de enviar. El original se guarda aparte. */
export async function paraIA(file: File): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  const img = await createImageBitmap(file, { imageOrientation: "from-image" });
  const k = Math.min(1, LADO / Math.max(img.width, img.height));
  if (k === 1 && file.size <= MAX_IA && /jpeg|png|webp/.test(file.type)) { img.close(); return file; }
  const lienzo = document.createElement("canvas");
  lienzo.width = Math.round(img.width * k); lienzo.height = Math.round(img.height * k);
  const c = lienzo.getContext("2d")!;
  c.fillStyle = "#fff"; c.fillRect(0, 0, lienzo.width, lienzo.height);
  c.drawImage(img, 0, 0, lienzo.width, lienzo.height);
  img.close();
  const blob = await new Promise<Blob | null>((r) => lienzo.toBlob(r, "image/jpeg", 0.85));
  if (!blob) throw new Error("no se pudo convertir");
  return new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
}

/** Controles de consistencia: avisan, no bloquean (hay comprobantes con redondeos o conceptos raros). */
function alertas(f: Form): string[] {
  const n = (v: string) => aNumero(v) ?? 0;
  const out: string[] = [];
  const total = n(f.total);
  const difiere = (a: number, b: number) => Math.abs(a - b) > 1;
  const renglones = f.items.reduce((s, i) => s + n(i.importe), 0);
  const esperados = [total, n(f.neto), total - n(f.percepciones) - n(f.otros)].filter((x) => x !== 0);
  if (renglones && esperados.length && esperados.every((x) => difiere(x, renglones)))
    out.push(`Los renglones suman ${formatPesos(renglones)} y no coinciden con el neto ni con el total. Puede faltar uno o haber un importe mal leído.`);
  if (f.neto.trim() && total && difiere(n(f.neto) + n(f.iva) + n(f.percepciones) + n(f.otros), total))
    out.push(`Neto + IVA + percepciones + otros da ${formatPesos(n(f.neto) + n(f.iva) + n(f.percepciones) + n(f.otros))} y el total dice ${formatPesos(total)}.`);
  if (!f.items.length) out.push("No hay renglones cargados.");
  return out;
}

type Destino = { control: ControlReceptor; empresaCuit: string | null; nombre: string | null; cuit: string | null; emisor: ComprobanteLeido["emisor"] };

function AvisoDestino({ d, aceptado, onAceptar }: { d: Destino; aceptado: boolean; onAceptar: (v: boolean) => void }) {
  if (d.control === "coincide") return <p className="flex items-center gap-2 text-sm text-[#2f855a]"><Check className="size-4 flex-none" /> Está emitido al CUIT de la empresa.</p>;
  if (d.control === "no_coincide") return (
    <div role="alert" className="space-y-2 rounded-xl border border-[#c0392b]/40 bg-snow-red p-3 text-sm">
      <p className="flex gap-2 font-semibold text-[#c0392b]"><TriangleAlert className="mt-0.5 size-4 flex-none" /> El CUIT no corresponde: este comprobante no está emitido a tu empresa.</p>
      <p>Está dirigido a {d.nombre ?? "otra persona"} ({d.cuit}). El CUIT de la empresa es {d.empresaCuit}. Revisá que no hayas adjuntado otro archivo.</p>
      <Checkbox checked={aceptado} onChange={onAceptar} label="Revisé el comprobante y quiero cargarlo igual" />
    </div>
  );
  return (
    <p className="flex gap-2 rounded-xl bg-snow-yellow p-3 text-sm"><TriangleAlert className="mt-0.5 size-4 flex-none" />
      {d.control === "sin_cuit_empresa"
        ? "No se puede verificar a quién está emitido: falta el CUIT de la empresa en Configuración → Empresa."
        : `No se ve el CUIT del destinatario${d.nombre ? ` (figura “${d.nombre}”)` : ""}. Verificá que este comprobante sea de la empresa.`}
    </p>
  );
}

function Campo({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return <label className={cn("block", className)}><span className="mb-1 block text-xs text-ink-60">{label}</span>{children}</label>;
}

export function CargarComprobante({ proveedores, onDone, onSucio, onGuardado }: { proveedores: ProveedorOpcion[]; onDone: () => void; onSucio: (v: boolean) => void; onGuardado?: (g: { comprobanteId: string; proveedorId: string; tipo: string }) => void | Promise<void> }) {
  const [archivo, setArchivo] = useState<File | null>(null);
  const [vista, setVista] = useState<string | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [leyendo, setLeyendo] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [destino, setDestino] = useState<Destino | null>(null);
  const [aceptado, setAceptado] = useState(false);
  const [aceptadoEn, setAceptadoEn] = useState<string | null>(null); // proveedor para el que se confirmó la diferencia
  const [impagos, setImpagos] = useState<{ prov: string; lista: { pedido: string; monto: number }[] }>({ prov: "", lista: [] });
  const [sinFactura, setSinFactura] = useState<{ prov: string; lista: { id: string; numero: number; falta: number }[] }>({ prov: "", lista: [] });
  const [ordenElegida, setOrdenElegida] = useState<string | null>(null); // null: la sugerida
  const [otraCompraDe, setOtraCompraDe] = useState<string | null>(null); // proveedor para el que se confirmó
  const [fin, setFin] = useState<{ nuevo: boolean; aviso: string | null } | null>(null);
  const foto = useRef<HTMLInputElement>(null);
  const elegir = useRef<HTMLInputElement>(null);

  useEffect(() => () => { if (vista) URL.revokeObjectURL(vista); }, [vista]);
  const provForm = form?.proveedorId ?? "";
  useEffect(() => {
    if (!provForm) return;
    let vivo = true;
    void deudaDePedidos(provForm).then((lista) => { if (vivo) setImpagos({ prov: provForm, lista }); }).catch(() => {});
    void comprasSinFactura(provForm).then((lista) => { if (vivo) { setSinFactura({ prov: provForm, lista }); setOrdenElegida(null); } }).catch(() => {});
    return () => { vivo = false; };
  }, [provForm]);
  useEffect(() => { onSucio(!!archivo && !fin); }, [archivo, fin, onSucio]);

  async function leer(original: File) {
    setError(null); setForm(null); setFin(null); setDestino(null); setAceptado(false); setAceptadoEn(null);
    setLeyendo(true);
    // Solo los PDF: de las fotos se guarda el original y a la IA va una copia achicada.
    const file = original.type === "application/pdf" ? await comprimir(original) : original;
    if (file.size > MAX_ORIGINAL) { setLeyendo(false); setError("El archivo supera los 10 MB."); return; }
    setArchivo(file); setVista(URL.createObjectURL(file));
    try {
      let envio: File;
      try { envio = await paraIA(file); } catch { throw new Error("No pudimos abrir la imagen. Probá con una foto en JPG o PNG."); }
      if (envio.size > MAX_IA) throw new Error("El PDF supera los 4 MB.");
      const fd = new FormData(); fd.set("archivo", envio);
      const r = await fetch("/api/comprobantes/leer", { method: "POST", body: fd });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.message ?? "No se pudo leer el comprobante.");
      setForm(desdeLectura(j.datos, j.proveedorId ?? ""));
      setDestino({ control: j.control, empresaCuit: j.empresaCuit, nombre: j.datos.receptor.nombre, cuit: j.datos.receptor.cuit, emisor: j.datos.emisor });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falló la conexión. Probá de nuevo.");
    } finally { setLeyendo(false); }
  }

  const reiniciar = () => { setArchivo(null); setVista(null); setForm(null); setError(null); setFin(null); };
  const set = (c: Partial<Form>) => setForm((f) => f && { ...f, ...c });
  const setItem = (id: string, c: Partial<Item>) => setForm((f) => f && { ...f, items: f.items.map((i) => (i.id === id ? { ...i, ...c } : i)) });
  const reformatear = (k: "neto" | "iva" | "percepciones" | "otros" | "total") => () => { const n = aNumero(form![k]); if (n != null && !Number.isNaN(n)) set({ [k]: formatPesos(n) }); };

  const elegido = proveedores.find((p) => p.id === form?.proveedorId);
  const cruzado = !!elegido && otroEmisor(destino?.emisor.cuit ?? null, elegido.cuit);
  const bloqueado = (destino?.control === "no_coincide" && !aceptado) || (cruzado && aceptadoEn !== elegido?.id);

  // Una nota de crédito puede ser el papel de algo que ya está contado a favor.
  const [cubrir, setCubrir] = useState<{ prov: string; lista: PorCubrir[] }>({ prov: "", lista: [] });
  const [marcados, setMarcados] = useState<string[]>([]);
  const provNota = form?.tipo === "nota_credito" ? form.proveedorId : "";
  useEffect(() => {
    if (!provNota) return;
    let vivo = true;
    void porCubrir(provNota).then((lista) => vivo && setCubrir({ prov: provNota, lista }));
    return () => { vivo = false; };
  }, [provNota]);
  // Ligada a su orden, la factura aparece sola en la compra y en sus pagos: no hay que volver a adjuntarla.
  const esFactura = !!form && !onGuardado && FACTURAS_LEGALES.includes(form.tipo);
  const pendientes = esFactura && sinFactura.prov === provForm ? sinFactura.lista : [];
  const orden = pendientes.length ? (ordenElegida ?? sugerirCompra(pendientes, form?.total ? aNumero(form.total) : null)) : "";
  const cubribles = provNota && cubrir.prov === provNota ? cubrir.lista : [];
  const yaDeben = impagos.prov === provForm ? impagos.lista : [];
  const otraCompra = !!provForm && otraCompraDe === provForm;

  async function guardar() {
    if (!form || !archivo || bloqueado) return;
    setError(null);
    const montos = [form.neto, form.iva, form.percepciones, form.otros, form.total, ...form.items.flatMap((i) => [i.cantidad, i.precio_unitario, i.alicuota_iva, i.importe])];
    if (montos.some((v) => Number.isNaN(aNumero(v)))) { setError("Hay un número mal escrito. Usá coma para los decimales."); return; }
    if (!form.fecha) { setError("Falta la fecha del comprobante."); return; }
    setGuardando(true);
    const entero = (v: string) => (v.replace(/\D/g, "") ? Number(v.replace(/\D/g, "")) : null);
    const pv = entero(form.punto_venta), numero = entero(form.numero);
    const puedeDeber = form.tipo !== "nota_credito" && form.tipo !== "presupuesto";
    const r = await guardarComprobante({
      proveedor_id: form.proveedorId || null,
      proveedor: { nombre: form.nombre, cuit: form.proveedorId ? "" : form.cuit, condicion_iva: form.condicion_iva as "", direccion: form.direccion },
      comprobante: {
        tipo: form.tipo, punto_venta: pv, numero, fecha: form.fecha, fecha_vencimiento: form.vencimiento || null, cae: form.cae, observaciones: "",
        neto: aNumero(form.neto), iva: aNumero(form.iva), percepciones: aNumero(form.percepciones), otros: aNumero(form.otros), total: aNumero(form.total) as number,
      },
      items: form.items.filter((i) => i.descripcion.trim() || i.importe.trim()).map((i) => ({
        codigo: i.codigo, descripcion: i.descripcion, unidad: i.unidad,
        cantidad: aNumero(i.cantidad), precio_unitario: aNumero(i.precio_unitario), alicuota_iva: aNumero(i.alicuota_iva), importe: aNumero(i.importe),
      })),
      generar_deuda: puedeDeber && form.deuda && !orden, // la deuda de una compra ya está en Pagos
      otra_compra: otraCompra,
    }).catch(() => ({ ok: false as const, error: "Falló la conexión. Antes de reintentar, fijate si el comprobante quedó cargado." }));
    if (!r.ok) { setError(r.error); setGuardando(false); return; }
    let sinVincular = false;
    for (const c of cubribles.filter((x) => marcados.includes(x.origenId))) {
      const v = await vincularNota(r.comprobanteId, c.tipo, c.origenId).catch(() => ({ ok: false as const }));
      if (!v.ok) sinVincular = true;
    }
    let sinOrden = false;
    if (orden) sinOrden = !(await vincularFactura(orden, r.comprobanteId).catch(() => ({ ok: false as const }))).ok;
    await onGuardado?.({ comprobanteId: r.comprobanteId, proveedorId: r.proveedorId, tipo: form.tipo });

    // La foto va al legajo del proveedor. Si falla, los datos ya están guardados: se avisa.
    let aviso: string | null = null;
    try {
      const prep = await prepararSubida(r.proveedorId, archivo.name);
      if (!prep.ok || !prep.path) throw new Error();
      const sb = createClient();
      const { error: e } = await sb.storage.from("proveedores-docs").upload(prep.path, archivo, { contentType: archivo.type || undefined });
      if (e) throw new Error();
      const reg = await registrarDocumento({ proveedorId: r.proveedorId, path: prep.path, nombre: `${nombreComprobante(form.tipo, pv, numero)} · ${archivo.name}`, tipo: categoriaDocumento(form.tipo), mime: archivo.type, tamano: archivo.size, fecha: form.fecha, comprobanteId: r.comprobanteId });
      if (!reg.ok) { await sb.storage.from("proveedores-docs").remove([prep.path]); throw new Error(); }
    } catch { aviso = "Los datos se guardaron, pero la foto no se pudo subir. Adjuntala desde la pestaña Documentos del proveedor."; }
    setGuardando(false);
    if (sinVincular) aviso = [aviso, "La nota se guardó, pero no pudimos vincularla: hacelo en Cuentas corrientes → Saldos."].filter(Boolean).join(" ");
    if (sinOrden) aviso = [aviso, "La factura se guardó, pero no pudimos ligarla a la orden: hacelo en Facturas pendientes."].filter(Boolean).join(" ");
    setFin({ nuevo: r.proveedorNuevo, aviso });
  }

  if (fin) return (
    <div className="flex flex-col items-center gap-3 px-6 pb-8 pt-4 text-center">
      <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 420, damping: 16 }} className="grid size-14 place-items-center rounded-full bg-snow-green text-[#2f855a]"><Check className="size-7" /></motion.span>
      <p className="font-semibold">{fin.nuevo ? "Proveedor creado y comprobante cargado" : "Comprobante cargado"}</p>
      {fin.aviso && <p role="alert" className="max-w-sm text-sm text-[#c0392b]">{fin.aviso}</p>}
      <div className="mt-2 flex gap-2"><button type="button" className={btnGhost} onClick={reiniciar}>Cargar otro</button><button type="button" className={btnPrimary} onClick={onDone}>Listo</button></div>
    </div>
  );

  if (!archivo) return (
    <div className="space-y-4 px-6 pb-6">
      <p className="text-ink-60">Sacá una foto o subí el PDF de una factura, factura X, presupuesto o remito. La IA lee los datos y vos los revisás antes de guardar.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {([[foto, Camera, "Sacar foto", "Desde el celular"], [elegir, FileUp, "Elegir archivo", "Foto o PDF, hasta 10 MB"]] as const).map(([ref, Icono, titulo, ayuda]) => (
          <button key={titulo} type="button" onClick={() => ref.current?.click()} className="grid place-items-center gap-1 rounded-2xl bg-wash px-4 py-9 transition-colors hover:bg-black/[.05]">
            <Icono className="size-8 text-ink-60" strokeWidth={1.6} /><b className="font-semibold">{titulo}</b><span className="text-xs text-ink-40">{ayuda}</span>
          </button>
        ))}
      </div>
      {error && <p role="alert" className="text-sm text-[#c0392b]">{error}</p>}
      <input ref={foto} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void leer(f); }} />
      <input ref={elegir} type="file" accept="image/*,application/pdf" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void leer(f); }} />
    </div>
  );

  const avisos = form ? alertas(form) : [];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col overflow-auto lg:flex-row lg:overflow-hidden">
        <div className="bg-wash p-3 lg:w-[38%] lg:overflow-auto">
          {vista && (archivo.type === "application/pdf"
            ? <iframe src={vista} title="Comprobante" className="h-72 w-full rounded-lg bg-white lg:h-full" />
            // eslint-disable-next-line @next/next/no-img-element -- vista previa local (blob:)
            : <a href={vista} target="_blank" rel="noreferrer" title="Ver a tamaño completo"><img src={vista} alt="Comprobante cargado" className="max-h-72 w-full rounded-lg object-contain lg:max-h-none" /></a>)}
        </div>

        <div className="min-w-0 flex-1 space-y-5 px-6 py-4 lg:overflow-auto">
          {leyendo && (
            <div role="status" className="grid place-items-center gap-2 py-16 text-center">
              <motion.span animate={{ rotate: [0, 12, -12, 0], scale: [1, 1.15, 1] }} transition={{ duration: 1.4, repeat: Infinity }}><Sparkles className="size-8 text-[#c2410c]" /></motion.span>
              <p className="font-semibold">Leyendo el comprobante…</p><p className="text-xs text-ink-40">Puede tardar hasta un minuto.</p>
            </div>
          )}
          {!leyendo && !form && (
            <div className="space-y-3 py-10 text-center">
              <p role="alert" className="text-[#c0392b]">{error}</p>
              <div className="flex justify-center gap-2"><button type="button" className={btnGhost} onClick={reiniciar}>Elegir otro</button><button type="button" className={btnPrimary} onClick={() => leer(archivo)}>Reintentar</button></div>
            </div>
          )}
          {form && (
            <>
              <p className="flex items-center gap-2 rounded-xl border border-[#c2410c]/30 bg-[#c2410c]/[.04] p-3 text-sm"><Sparkles className="size-4 flex-none text-[#c2410c]" /> Compará cada dato con la imagen antes de guardar: la IA puede equivocarse.</p>

              {destino && <AvisoDestino d={destino} aceptado={aceptado} onAceptar={setAceptado} />}

              <section className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-40">Proveedor</h3>
                <Select value={form.proveedorId} onChange={(v) => set({ proveedorId: v })} options={proveedores.map((p) => [p.id, p.nombre] as const)} placeholder="➕ Crear proveedor nuevo" aria-label="Proveedor" />
                {cruzado && (
                  <div role="alert" className="space-y-2 rounded-xl border border-[#c0392b]/40 bg-snow-red p-3 text-sm">
                    <p className="flex gap-2 font-semibold text-[#c0392b]"><TriangleAlert className="mt-0.5 size-4 flex-none" /> Esta factura es de {destino!.emisor.nombre ?? "otro proveedor"} y la estás cargando en {elegido.nombre}.</p>
                    <p>El CUIT de quien la emitió es {destino!.emisor.cuit} y el del proveedor elegido es {elegido.cuit}.</p>
                    <Checkbox checked={aceptadoEn === elegido.id} onChange={(v) => setAceptadoEn(v ? elegido.id : null)} label="Revisé y quiero cargarla en este proveedor igual" />
                  </div>
                )}
                {elegido ? <p className="text-xs text-ink-40">Ya está cargado{elegido.cuit ? ` · CUIT ${elegido.cuit}` : ""}. Sus datos no se modifican.</p> : (
                  <div className="grid grid-cols-2 gap-3">
                    <Campo label="Nombre"><input className={input} value={form.nombre} onChange={(e) => set({ nombre: e.target.value })} /></Campo>
                    <Campo label="CUIT"><input className={input} value={form.cuit} onChange={(e) => set({ cuit: e.target.value })} /></Campo>
                    <Campo label="Condición IVA"><Select value={form.condicion_iva} onChange={(v) => set({ condicion_iva: v })} options={CONDICIONES_IVA} /></Campo>
                    <Campo label="Dirección"><input className={input} value={form.direccion} onChange={(e) => set({ direccion: e.target.value })} /></Campo>
                  </div>
                )}
              </section>

              <section className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-40">Comprobante</h3>
                <div className="grid grid-cols-6 gap-3">
                  <Campo label="Tipo" className="col-span-2"><Select value={form.tipo} onChange={(v) => set({ tipo: v as TipoComprobante })} options={TIPOS_COMPROBANTE} placeholder={null} /></Campo>
                  <Campo label="Punto de venta" className="col-span-2"><input className={input} inputMode="numeric" value={form.punto_venta} onChange={(e) => set({ punto_venta: e.target.value })} /></Campo>
                  <Campo label="Número" className="col-span-2"><input className={input} inputMode="numeric" value={form.numero} onChange={(e) => set({ numero: e.target.value })} /></Campo>
                  <Campo label="Fecha" className="col-span-2"><DatePicker value={form.fecha} onChange={(v) => set({ fecha: v })} /></Campo>
                  <Campo label="Vence el pago" className="col-span-2"><DatePicker value={form.vencimiento} onChange={(v) => set({ vencimiento: v })} /></Campo>
                  <Campo label="CAE" className="col-span-2"><input className={input} value={form.cae} onChange={(e) => set({ cae: e.target.value })} /></Campo>
                </div>
              </section>

              <section className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-40">Renglones · {form.items.length}</h3>
                <div className="overflow-x-auto rounded-xl border border-line">
                  <table className="w-full min-w-[640px] text-sm">
                    <thead className="text-left text-xs text-ink-40"><tr>{["Código", "Descripción", "Cant.", "Unidad", "P. unitario", "IVA %", "Importe", ""].map((h) => <th key={h} className="px-2 py-2 font-normal">{h}</th>)}</tr></thead>
                    <tbody>
                      {form.items.map((i) => (
                        <tr key={i.id} className="border-t border-line">
                          {([["codigo", "Código", "w-20"], ["descripcion", "Descripción", "min-w-44"], ["cantidad", "Cantidad", "w-16"], ["unidad", "Unidad", "w-20"], ["precio_unitario", "Precio unitario", "w-28"], ["alicuota_iva", "Alícuota de IVA", "w-16"], ["importe", "Importe", "w-28"]] as const).map(([k, l, w]) => (
                            <td key={k} className={cn("px-0.5 py-0.5", w)}><input className={celda} aria-label={l} value={i[k]} onChange={(e) => setItem(i.id, { [k]: e.target.value })} /></td>
                          ))}
                          <td><button type="button" aria-label="Quitar renglón" onClick={() => set({ items: form.items.filter((x) => x.id !== i.id) })} className="grid size-8 place-items-center rounded-lg text-ink-40 hover:bg-black/5 hover:text-[#c0392b]"><Trash2 className="size-4" /></button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <button type="button" onClick={() => set({ items: [...form.items, itemVacio()] })} className="flex h-8 items-center gap-1.5 rounded-lg px-2 text-sm text-ink-60 hover:bg-wash"><Plus className="size-4" /> Agregar renglón</button>
              </section>

              <section className="grid grid-cols-5 gap-3">
                {([["neto", "Neto"], ["iva", "IVA"], ["percepciones", "Percepciones"], ["otros", "Otros"], ["total", "Total"]] as const).map(([k, l]) => (
                  <Campo key={k} label={l}><input className={cn(input, "tabular-nums", k === "total" && "font-semibold")} value={form[k]} onChange={(e) => set({ [k]: e.target.value })} onBlur={reformatear(k)} /></Campo>
                ))}
              </section>

              {avisos.length > 0 && (
                <ul className="space-y-1 rounded-xl bg-snow-yellow p-3 text-sm">
                  {avisos.map((a) => <li key={a} className="flex gap-2"><TriangleAlert className="mt-0.5 size-4 flex-none" /> {a}</li>)}
                </ul>
              )}

              {form.tipo === "nota_credito" && <p role="status" className="rounded-xl bg-wash p-3 text-sm">Al guardar, baja la deuda pendiente con este proveedor. Lo que sobre queda en <b>Cuentas corrientes → Saldos</b>.</p>}
              {cubribles.length > 0 && (
                <motion.div role="alert" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="space-y-2 rounded-xl border border-[#d97706] bg-[#fef3c7] p-3 text-sm text-[#92400e]">
                  <p className="flex gap-2 font-semibold"><TriangleAlert className="mt-0.5 size-4 flex-none" /> Esta nota puede ser algo que ya está contado</p>
                  <p>Marcá lo que corresponda para que no se descuente dos veces.</p>
                  {cubribles.map((c) => <Checkbox key={c.origenId} className="items-center gap-2" checked={marcados.includes(c.origenId)} onChange={(v) => setMarcados((m) => (v ? [...m, c.origenId] : m.filter((x) => x !== c.origenId)))} label={`Es por ${c.etiqueta} · ${formatPesos(c.monto)}`} />)}
                </motion.div>
              )}
              {pendientes.length > 0 && (
                  <div className="space-y-1">
                    <span className="block text-sm font-semibold">¿De qué orden es esta factura?</span>
                    <Select value={orden} onChange={setOrdenElegida} placeholder="De ninguna de estas" aria-label="Orden de la factura" className="h-10 w-full" options={pendientes.map((c) => [c.id, `Orden #${String(c.numero).padStart(5, "0")} · falta facturar ${formatPesos(c.falta)}`])} />
                    <p className="text-xs text-ink-60">{orden ? "La factura va a aparecer sola en la compra y en sus pagos. La deuda ya está en Pagos." : "Sin orden, queda suelta hasta que la vincules en Facturas pendientes."}</p>
                  </div>
                )}
              {form.tipo !== "nota_credito" && form.tipo !== "presupuesto" && !orden && !onGuardado && (
                <Checkbox checked={form.deuda} onChange={(v) => set({ deuda: v })} label="Falta pagarlo: agregar la deuda en Pagos" />
              )}
              {!orden && form.deuda && form.tipo !== "nota_credito" && form.tipo !== "presupuesto" && yaDeben.length > 0 && (
                <motion.div role="alert" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="space-y-2 rounded-xl border border-[#d97706] bg-[#fef3c7] p-3 text-sm text-[#92400e]">
                  <p className="flex gap-2 font-semibold"><TriangleAlert className="mt-0.5 size-4 flex-none" /> Esa deuda puede estar ya cargada</p>
                  <ul className="list-disc pl-8">{yaDeben.map((d) => <li key={d.pedido}>{d.pedido}: {formatPesos(d.monto)} pendientes en Pagos</li>)}</ul>
                  <p>Si esta factura es de uno de esos pedidos, destildá «Falta pagarlo».</p>
                  <Checkbox className="items-center gap-2" checked={otraCompra} onChange={(v) => setOtraCompraDe(v ? provForm : null)} label="Es otra compra: sumar la deuda igual" />
                </motion.div>
              )}
            </>
          )}
        </div>
      </div>

      {form && (
        <div className="flex items-center gap-3 border-t border-line px-6 py-4">
          {error && <p role="alert" className="text-sm text-[#c0392b]">{error}</p>}
          <button type="button" className={cn(btnGhost, "ml-auto")} disabled={guardando} onClick={reiniciar}>Descartar</button>
          <button type="button" className={cn(btnPrimary, "disabled:opacity-50")} disabled={guardando || bloqueado} onClick={guardar}>{guardando ? "Guardando…" : "Confirmar y guardar"}</button>
        </div>
      )}
    </div>
  );
}
