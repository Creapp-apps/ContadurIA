"use client";
import { AnimatePresence, motion } from "motion/react";
import { CircleAlert, CircleCheck, ClipboardPaste, CloudUpload, Sparkles, X } from "lucide-react";
import { useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/** Zona de arrastrar y soltar archivos (basada en "File Upload Card" de 21st.dev, adaptada a los estilos de la app). */
export type CargaArchivo = {
  id: string;
  nombre: string;
  tamano: number;
  progreso: number; // 0-100
  estado: "procesando" | "listo" | "error";
  detalle?: string;
};

const tamanoLegible = (b: number) => (b < 1024 ? `${b} B` : b < 1048576 ? `${Math.round(b / 1024)} KB` : `${(b / 1048576).toFixed(1)} MB`);
const extension = (n: string) => (n.includes(".") ? n.split(".").pop()!.toUpperCase().slice(0, 4) : "ARCH");

export function ZonaCarga({ archivos, onArchivos, onQuitar, accept, titulo, ayuda, etiquetaProceso = "Subiendo…", conIA, onTexto, disabled }: {
  archivos: CargaArchivo[]; onArchivos: (f: File[]) => void; onQuitar: (id: string) => void; accept?: string; titulo: string; ayuda: string; etiquetaProceso?: string; conIA?: boolean; /** Si se pasa, aparece "Ingresar texto" y se acepta pegar (Ctrl+V). Sin argumento = abrir el cuadro de texto. */ onTexto?: (texto?: string) => void; disabled?: boolean;
}) {
  const [arrastrando, setArrastrando] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const idInput = useId();
  // Contador: dragenter/leave se disparan también por los hijos y haría parpadear el estado.
  const nivel = useRef(0);

  const entregar = (lista: FileList | File[] | null) => { const f = lista ? Array.from(lista) : []; if (f.length && !disabled) onArchivos(f); };

  return (
    <div className="space-y-3">
      <motion.div
        role="button" tabIndex={disabled ? -1 : 0} aria-label={titulo} aria-disabled={disabled}
        onClick={() => !disabled && input.current?.click()}
        onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && !disabled) { e.preventDefault(); input.current?.click(); } }}
        onPaste={(e) => {
          // Ctrl+V sobre la zona: archivos/capturas → como si se hubieran soltado; texto → cuadro de texto.
          const archivos = Array.from(e.clipboardData.files);
          if (archivos.length) { e.preventDefault(); entregar(archivos); return; }
          const t = e.clipboardData.getData("text/plain");
          if (t.trim() && onTexto) { e.preventDefault(); onTexto(t); }
        }}
        onDragEnter={(e) => { e.preventDefault(); nivel.current++; setArrastrando(true); }}
        onDragLeave={(e) => { e.preventDefault(); if (--nivel.current <= 0) { nivel.current = 0; setArrastrando(false); } }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); nivel.current = 0; setArrastrando(false); entregar(e.dataTransfer.files); }}
        animate={{ scale: arrastrando ? 1.02 : 1 }} transition={{ type: "spring", stiffness: 300, damping: 20 }}
        className={cn("relative grid cursor-pointer place-items-center overflow-hidden rounded-2xl px-6 py-9 text-center outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ink/30",
          arrastrando ? "bg-[#c2410c]/[.07]" : "bg-wash hover:bg-black/[.04]", disabled && "pointer-events-none opacity-50")}>
        {/* Borde punteado que "camina" mientras se arrastra */}
        <svg aria-hidden className="pointer-events-none absolute inset-0 size-full">
          <motion.rect x="1.5" y="1.5" rx="16" ry="16" width="calc(100% - 3px)" height="calc(100% - 3px)" fill="none" strokeWidth="2" strokeDasharray="7 7"
            className={arrastrando ? "stroke-[#c2410c]" : "stroke-ink/20"} animate={arrastrando ? { strokeDashoffset: [0, -28] } : { strokeDashoffset: 0 }}
            transition={arrastrando ? { duration: 0.9, repeat: Infinity, ease: "linear" } : { duration: 0.2 }} />
        </svg>

        <div className="relative">
          <AnimatePresence>
            {arrastrando && [0, 1].map((i) => (
              <motion.span key={i} aria-hidden className="absolute left-1/2 top-1/2 size-16 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#c2410c]/50"
                initial={{ scale: 0.8, opacity: 0.8 }} animate={{ scale: 2.4, opacity: 0 }} exit={{ opacity: 0 }}
                transition={{ duration: 1.4, repeat: Infinity, delay: i * 0.7, ease: "easeOut" }} />
            ))}
          </AnimatePresence>
          <motion.div animate={arrastrando ? { y: -4, scale: 1.2, rotate: [0, -8, 8, 0] } : { y: [0, -6, 0], scale: 1, rotate: 0 }}
            transition={arrastrando ? { duration: 0.5 } : { duration: 2.6, repeat: Infinity, ease: "easeInOut" }}
            className={cn("relative mx-auto grid size-16 place-items-center rounded-2xl shadow-sm transition-colors", arrastrando ? "bg-[#c2410c] text-white" : "bg-white text-ink-60")}>
            <CloudUpload className="size-8" strokeWidth={1.7} />
          </motion.div>
        </div>

        <p className="relative mt-4 font-semibold">{arrastrando ? "¡Soltá los archivos acá!" : titulo}</p>
        <p className="relative mt-1 max-w-sm text-xs text-ink-40">{ayuda}</p>
        <div className="relative mt-4 flex flex-wrap items-center justify-center gap-2">
          <span className={cn("inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-sm font-medium transition-colors", arrastrando ? "bg-[#c2410c] text-white" : "bg-white text-ink shadow-sm")}>
            {conIA && <Sparkles className="size-4" />} Elegir archivos
          </span>
          {onTexto && (
            <button type="button" onClick={(e) => { e.stopPropagation(); onTexto(); }}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white px-4 text-sm font-medium text-ink shadow-sm outline-none transition-colors hover:bg-ink hover:text-white focus-visible:ring-2 focus-visible:ring-ink/30">
              <ClipboardPaste className="size-4" /> Ingresar texto
            </button>
          )}
        </div>
        <input ref={input} id={idInput} type="file" multiple accept={accept} className="hidden" onChange={(e) => { entregar(e.target.files); e.target.value = ""; }} />
      </motion.div>

      <ul className="space-y-2">
        <AnimatePresence initial={false}>
          {archivos.map((a) => (
            <motion.li key={a.id} layout initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 20, transition: { duration: 0.15 } }}
              className="flex items-center gap-3 rounded-xl border border-line bg-white p-3">
              <span className={cn("grid size-10 flex-none place-items-center rounded-lg text-xs font-bold", a.estado === "error" ? "bg-snow-red text-[#c0392b]" : "bg-wash text-ink-60")}>{extension(a.nombre)}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{a.nombre}</p>
                <p className={cn("text-xs", a.estado === "error" ? "text-[#c0392b]" : "text-ink-40")}>
                  {tamanoLegible(a.tamano)} · {a.estado === "procesando" ? (a.detalle ?? etiquetaProceso) : a.estado === "listo" ? (a.detalle ?? "Listo") : (a.detalle ?? "No se pudo procesar")}
                </p>
                {a.estado === "procesando" && (
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-wash">
                    <motion.div className="h-full rounded-full bg-gradient-to-r from-[#c2410c] to-[#fb923c]" animate={{ width: `${a.progreso}%` }} transition={{ ease: "easeOut", duration: 0.4 }} />
                  </div>
                )}
              </div>
              {a.estado === "listo" && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 14 }}><CircleCheck className="size-5 text-[#2f855a]" /></motion.span>}
              {a.estado === "error" && <CircleAlert className="size-5 text-[#c0392b]" />}
              <button type="button" aria-label={`Quitar ${a.nombre}`} onClick={() => onQuitar(a.id)} className="grid size-8 flex-none place-items-center rounded-lg text-ink-40 hover:bg-black/5 hover:text-ink"><X className="size-4" /></button>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </div>
  );
}
