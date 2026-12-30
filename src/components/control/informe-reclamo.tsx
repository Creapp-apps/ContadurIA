"use client";
import { AnimatePresence, motion } from "motion/react";
import { Download, ImagePlus, MessageCircle, X } from "lucide-react";
import { useState } from "react";
import { enlaceWhatsApp, numeroWhatsApp } from "@/components/pipeline/plantillas";
import { Segmented, btnGhost, btnPrimary } from "@/components/ui/page";
import { formatNum } from "@/lib/format";
import { formatPesos } from "@/lib/pesos";
import { cn } from "@/lib/utils";
import type { Control, Empresa } from "./control-view";
import { armarInforme, nombreInforme, prepararFoto, type Foto, type Informe } from "./informe-pdf";

const MAX_FOTOS = 4;
const cant = (n: number) => formatNum(n, n % 1 ? 2 : 0);

/** Arma la hoja de reclamo: fotos por producto, comentario y envío. Las fotos no se guardan: viajan dentro del PDF. */
export function InformeReclamo({ reclamos, empresa }: { reclamos: Control[]; empresa: Empresa }) {
  const [fotos, setFotos] = useState<Record<string, Foto[]>>({});
  const [pedido, setPedido] = useState<"cambio" | "reintegro">("cambio");
  const [comentario, setComentario] = useState("");
  const [aviso, setAviso] = useState<string | null>(null);
  const [{ proveedor, contacto, telefono }] = reclamos;
  const numero = numeroWhatsApp(telefono);

  const armar = (): Informe => ({
    empresa, proveedor, pedido, comentario, fecha: new Date().toLocaleDateString("en-CA"),
    items: reclamos.map((r) => ({ numero: r.numero, producto: r.producto, color: r.color, cantidad: r.rechazadas, motivo: r.motivo ?? "", importe: r.precio * r.rechazadas, fotos: fotos[r.id] ?? [] })),
  });
  const agregar = async (id: string, archivos: File[]) => {
    setAviso(null);
    const libres = MAX_FOTOS - (fotos[id]?.length ?? 0);
    const listas: Foto[] = [];
    for (const a of archivos.slice(0, libres)) {
      try { listas.push(await prepararFoto(a)); } catch { setAviso(`No pudimos leer «${a.name}». Usá una foto JPG o PNG.`); }
    }
    if (archivos.length > libres) setAviso(`Hasta ${MAX_FOTOS} fotos por producto.`);
    if (listas.length) setFotos((f) => ({ ...f, [id]: [...(f[id] ?? []), ...listas].slice(0, MAX_FOTOS) }));
  };
  const descargar = () => { const i = armar(); armarInforme(i).save(nombreInforme(i)); };
  const porWhatsApp = () => {
    const i = armar(), nombre = nombreInforme(i);
    const texto = `Hola ${contacto || proveedor} 👋 Te escribimos de ${empresa.nombre}.\n⚠️ Tenemos un reclamo:\n${i.items.map((x) => `• ${cant(x.cantidad)} × ${x.producto} (pedido #${String(x.numero).padStart(5, "0")}): ${x.motivo}`).join("\n")}\n📎 Te adjunto la hoja de reclamo con las fotos.`;
    const archivo = new File([armarInforme(i).output("blob")], nombre, { type: "application/pdf" });
    // En el celular se comparte el PDF directo; en la compu se descarga y se abre el chat para adjuntarlo.
    if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [archivo] })) { navigator.share({ files: [archivo], text: texto }).catch(() => undefined); return; }
    armarInforme(i).save(nombre);
    window.open(enlaceWhatsApp(numero!, texto), "_blank", "noopener");
    setAviso(`Se descargó ${nombre}. Arrastralo al chat de WhatsApp para adjuntarlo.`);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 space-y-3 overflow-auto px-6 pb-4">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-medium">¿Qué le pedís?</span>
          <Segmented id="pedido-reclamo" value={pedido} onChange={(v) => setPedido(v as "cambio" | "reintegro")} options={[["cambio", "Que lo cambie"], ["reintegro", "Que devuelva la plata"]]} />
        </div>
        {reclamos.map((r) => <Producto key={r.id} r={r} fotos={fotos[r.id] ?? []} onAgregar={(a) => void agregar(r.id, a)} onQuitar={(id) => setFotos((f) => ({ ...f, [r.id]: f[r.id].filter((x) => x.id !== id) }))} />)}
        <label className="block text-sm font-medium">Comentario (opcional)
          <textarea rows={2} maxLength={500} value={comentario} onChange={(e) => setComentario(e.target.value)} placeholder="Ej: llegó así en la caja, lo abrimos hoy" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 font-normal outline-none focus:ring-2 focus:ring-ink/10" />
        </label>
        <p className="text-right text-sm">Total reclamado: <b className="tabular-nums">{formatPesos(reclamos.reduce((s, r) => s + r.precio * r.rechazadas, 0))}</b></p>
        {aviso && <p role="status" className="rounded-lg bg-snow-yellow px-3 py-2 text-sm">{aviso}</p>}
      </div>
      <div className="flex flex-wrap justify-end gap-2 border-t border-line px-6 py-4">
        <button type="button" onClick={descargar} className={btnGhost + " bg-wash"}><Download className="size-4" /> Descargar PDF</button>
        {numero && <button type="button" onClick={porWhatsApp} className={btnPrimary}><MessageCircle className="size-4" /> Enviar por WhatsApp</button>}
      </div>
    </div>
  );
}

function Producto({ r, fotos, onAgregar, onQuitar }: { r: Control; fotos: Foto[]; onAgregar: (a: File[]) => void; onQuitar: (id: string) => void }) {
  const [encima, setEncima] = useState(false);
  return (
    <section aria-label={r.producto} className="rounded-xl border border-line p-3"
      onDragOver={(e) => { e.preventDefault(); setEncima(true); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setEncima(false); }}
      onDrop={(e) => { e.preventDefault(); setEncima(false); onAgregar([...e.dataTransfer.files].filter((f) => f.type.startsWith("image/"))); }}>
      <p className="font-semibold">{cant(r.rechazadas)} × {r.producto} <span className="text-xs font-normal text-ink-40">Pedido #{String(r.numero).padStart(5, "0")}</span></p>
      <p className="text-sm text-ink-60">{r.motivo}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <AnimatePresence initial={false}>
          {fotos.map((f) => (
            <motion.figure key={f.id} initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.5, opacity: 0 }} transition={{ type: "spring", stiffness: 420, damping: 24 }} className="relative size-20">
              {/* eslint-disable-next-line @next/next/no-img-element -- vista previa local, no hay URL remota que optimizar */}
              <img src={f.url} alt={`Foto de la falla de ${r.producto}`} className="size-full rounded-lg object-cover" />
              <button type="button" onClick={() => onQuitar(f.id)} aria-label="Quitar foto" className="absolute -right-1.5 -top-1.5 grid size-5 place-items-center rounded-full bg-ink text-white"><X className="size-3" /></button>
            </motion.figure>
          ))}
        </AnimatePresence>
        {fotos.length < MAX_FOTOS && (
          <motion.label animate={{ scale: encima ? 1.03 : 1 }} className={cn("relative flex h-20 min-w-[160px] flex-1 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed text-xs text-ink-60 focus-within:ring-2 focus-within:ring-ink/20", encima ? "border-[#c2410c] bg-[#c2410c]/10 text-[#9a3412]" : "border-line hover:bg-wash")}>
            <ImagePlus className="size-5" />{encima ? "Soltá la foto" : "Arrastrá fotos o tocá para elegir"}
            <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => { onAgregar([...(e.target.files ?? [])]); e.target.value = ""; }} />
          </motion.label>
        )}
      </div>
    </section>
  );
}
