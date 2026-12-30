"use client";
import { motion } from "motion/react";
import { Camera, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { prepararSubida, registrarDocumento } from "@/app/(app)/proveedores/archivos-actions";
import { guardarComprobante } from "@/app/(app)/proveedores/comprobantes-actions";
import { paraIA } from "@/components/proveedores/cargar-comprobante";
import { InputPesos, pesosANumero } from "@/components/ui/input-pesos";
import { btnGhost, btnPrimary } from "@/components/ui/page";
import { Trabajando } from "@/components/ui/zona-carga";
import { comprimir } from "@/lib/comprimir";
import { hoyAR } from "@/lib/fechas";
import { avisosDeNota, notaDeLectura, type Lectura } from "@/lib/nota-lectura";
import { carpetaDevolucion } from "@/lib/orden-pago";
import { formatPesos } from "@/lib/pesos";
import { createClient } from "@/lib/supabase/client";

/** La IA lee la nota de crédito, se revisa el importe y recién ahí se aplica en la cuenta corriente. */
export function SubirNota({ proveedorId, controlId, devuelto, onListo }: { proveedorId: string; controlId: string; devuelto: number; onListo: () => Promise<void> }) {
  const router = useRouter();
  const [ocupado, setOcupado] = useState<string[] | null>(null);
  const [revision, setRevision] = useState<{ file: File; leido: Lectura } | null>(null);
  const [monto, setMonto] = useState("");
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const total = pesosANumero(monto);

  async function leer(original: File) {
    setError(null); setOcupado(["Leyendo la nota de crédito…", "Buscando el importe…"]);
    try {
      const file = await comprimir(original);
      if (file.size > 10 * 1024 * 1024) throw new Error("El archivo supera los 10 MB.");
      const leido = await paraIA(file).then(async (envio) => {
        const fd = new FormData(); fd.set("archivo", envio);
        const r = await fetch("/api/comprobantes/leer", { method: "POST", body: fd });
        return r.ok ? ((await r.json()).datos as Lectura) : null;
      }).catch(() => null);
      setMonto(leido?.total != null ? String(leido.total).replace(".", ",") : "");
      setRevision({ file, leido });
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "No se pudo leer el archivo.");
    } finally { setOcupado(null); }
  }

  async function aplicar() {
    if (!revision || !(total > 0)) return;
    setError(null); setOcupado(["Aplicando en la cuenta corriente…", "Guardando el archivo…"]);
    try {
      const r = await guardarComprobante(notaDeLectura(revision.leido, proveedorId, total, hoyAR()));
      if (!r.ok) throw new Error(r.error);
      // La nota ya quedó aplicada: si el archivo falla, se avisa sin volver a aplicarla.
      const prep = await prepararSubida(proveedorId, revision.file.name, carpetaDevolucion(controlId));
      const sb = createClient();
      const subida = prep.ok && prep.path ? await sb.storage.from("proveedores-docs").upload(prep.path, revision.file, { contentType: revision.file.type || undefined }) : null;
      const reg = subida && !subida.error ? await registrarDocumento({ proveedorId, path: prep.path!, nombre: `Nota de crédito · ${revision.file.name}`, tipo: "nota_credito", mime: revision.file.type, tamano: revision.file.size, fecha: revision.leido?.fecha ?? "", comprobanteId: r.comprobanteId }) : null;
      setRevision(null);
      if (!reg?.ok) setError("La nota se aplicó en la cuenta, pero el archivo no se pudo guardar. Adjuntalo desde Documentos del proveedor.");
      await onListo();
      router.refresh();
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : "No se pudo aplicar la nota.");
    } finally { setOcupado(null); }
  }

  return (
    <div className="space-y-2">
      {ocupado ? <Trabajando mensajes={ocupado} /> : revision ? (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-2 rounded-xl border-2 border-[#1c1917] p-3">
          <p className="truncate text-xs text-ink-60">{revision.file.name}</p>
          {avisosDeNota(revision.leido, devuelto).map((a) => <p key={a} role="alert" className="flex gap-2 rounded-lg border border-[#d97706] bg-[#fef3c7] px-3 py-2 text-sm text-[#92400e]"><TriangleAlert className="mt-0.5 size-4 flex-none" />{a}</p>)}
          <label className="block w-52 text-sm font-semibold">Importe de la nota<InputPesos aria-label="Importe de la nota de crédito" value={monto} onChange={setMonto} className="mt-1 h-10" /></label>
          <p className="text-sm text-ink-60">{total > 0 ? `${formatPesos(total)} se descuentan de lo que le debés a este proveedor.` : "Cargá el importe para poder aplicarla."}</p>
          <div className="flex gap-2">
            <button type="button" disabled={!(total > 0)} onClick={() => void aplicar()} className={btnPrimary + " disabled:opacity-50"}>Aplicar en la cuenta corriente</button>
            <button type="button" onClick={() => setRevision(null)} className={btnGhost}>Cancelar</button>
          </div>
        </motion.div>
      ) : <button type="button" onClick={() => input.current?.click()} className="inline-flex h-10 items-center gap-2 rounded-lg bg-ink px-4 text-sm font-semibold text-white"><Camera className="size-4" /> Subir nota de crédito</button>}
      {error && <p role="alert" className="text-sm text-[#c0392b]">{error}</p>}
      <input ref={input} type="file" accept="image/*,application/pdf" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void leer(f); }} />
    </div>
  );
}
