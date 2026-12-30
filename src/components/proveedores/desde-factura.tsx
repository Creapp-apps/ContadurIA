"use client";
import { Camera, FileUp, ScanText } from "lucide-react";
import { useRef, useState } from "react";
import { btnGhost } from "@/components/ui/page";
import { Trabajando } from "@/components/ui/zona-carga";
import { comprimir } from "@/lib/comprimir";
import type { ComprobanteLeido } from "@/lib/comprobantes";
import { paraIA } from "./cargar-comprobante";

const MAX_ORIGINAL = 10 * 1024 * 1024, MAX_IA = 4 * 1024 * 1024;

/** Foto o PDF de una factura: la IA lee los datos del que vende. El archivo se devuelve para guardarlo en Documentos. */
export function DesdeFactura({ onLeido }: { onLeido: (datos: ComprobanteLeido, archivo: File) => void }) {
  const [leyendo, setLeyendo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const foto = useRef<HTMLInputElement>(null), elegir = useRef<HTMLInputElement>(null);

  async function leer(original: File) {
    setError(null); setLeyendo(true);
    try {
      const file = original.type === "application/pdf" ? await comprimir(original) : original;
      if (file.size > MAX_ORIGINAL) throw new Error("El archivo supera los 10 MB.");
      let envio: File;
      try { envio = await paraIA(file); } catch { throw new Error("No pudimos abrir la imagen. Probá con una foto en JPG o PNG."); }
      if (envio.size > MAX_IA) throw new Error("El PDF supera los 4 MB.");
      const fd = new FormData(); fd.set("archivo", envio);
      const r = await fetch("/api/comprobantes/leer", { method: "POST", body: fd });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.message ?? "No se pudo leer la factura.");
      onLeido(j.datos, file);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Falló la conexión. Probá de nuevo.");
    } finally { setLeyendo(false); }
  }
  const alElegir = (e: React.ChangeEvent<HTMLInputElement>) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void leer(f); };

  return (
    <div className="rounded-2xl border border-dashed border-ink/20 bg-wash p-4">
      <p className="flex items-center gap-2 font-semibold"><ScanText className="size-4" /> Completar con una factura</p>
      <p className="mt-0.5 text-xs text-ink-60">La IA lee los datos de quien te vende. Revisalos antes de crear el proveedor.</p>
      {leyendo ? (
        <div className="mt-3"><Trabajando mensajes={["Mirando la factura…", "Buscando quién la emite…", "Leyendo CUIT, domicilio y contacto…", "Reconociendo el tipo de comprobante…", "Ya casi está…"]} /></div>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => foto.current?.click()} className={btnGhost + " bg-white"}><Camera className="size-4" /> Sacar foto</button>
          <button type="button" onClick={() => elegir.current?.click()} className={btnGhost + " bg-white"}><FileUp className="size-4" /> Elegir archivo</button>
        </div>
      )}
      {error && <p role="alert" className="mt-2 text-sm text-[#c0392b]">{error}</p>}
      <input ref={foto} type="file" accept="image/*" capture="environment" className="hidden" onChange={alElegir} />
      <input ref={elegir} type="file" accept="image/*,application/pdf" className="hidden" onChange={alElegir} />
    </div>
  );
}
