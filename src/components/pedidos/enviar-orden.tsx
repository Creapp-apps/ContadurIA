"use client";
import { motion } from "motion/react";
import { FileText, MessageCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { datosOrden, type OrdenImprimible } from "@/app/(app)/pedidos/actions";
import { enlaceWhatsApp, numeroWhatsApp, PLANTILLAS } from "@/components/pipeline/plantillas";
import { btnGhost, btnPrimary } from "@/components/ui/page";
import { totalOrden } from "@/lib/orden-texto";
import { descargarOrden } from "./orden-pdf";

/** Mandarle la orden al proveedor sin salir de donde estás. WhatsApp no deja adjuntar por enlace:
 *  se baja el PDF, se abre el chat con el detalle escrito y el archivo se arrastra ahí. */
export function EnviarOrden({ id, titulo, onClose }: { id: string; titulo: string; onClose: () => void }) {
  const [orden, setOrden] = useState<OrdenImprimible | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    void datosOrden(id).then((d) => { if (!vivo) return; if (d) setOrden(d); else setError("No pudimos leer la orden."); }).catch(() => vivo && setError("Falló la conexión."));
    return () => { vivo = false; };
  }, [id]);
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [onClose]);

  const pdf = () => { if (orden) void descargarOrden(orden).catch(() => setError("No pudimos generar el PDF.")); };
  const numero = orden ? numeroWhatsApp(orden.proveedor.telefono) : null;
  const texto = orden && PLANTILLAS[0].texto({ numero: orden.numero, contacto: "", empresa: orden.empresa.nombre, total: orden.total, totalTexto: totalOrden(orden), items: orden.items.map((i) => `${i.cantidad.toLocaleString("es-AR")} × ${i.descripcion}`) });

  return createPortal(
    <div className="fixed inset-0 z-[270] grid place-items-center p-4">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="absolute inset-0 bg-black/40" onClick={onClose} />
      <motion.div role="dialog" aria-modal="true" aria-label={titulo} initial={{ opacity: 0, y: 16, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} className="relative w-full max-w-sm space-y-3 rounded-2xl bg-white p-5 shadow-xl">
        <h2 className="text-lg font-semibold">{titulo}</h2>
        {!orden && !error && <p className="text-sm text-ink-60">Preparando la orden…</p>}
        {orden && (
          <>
            <p className="text-sm text-ink-60">{numero
              ? `Para ${orden.proveedor.nombre} (${orden.proveedor.telefono}). Se abre el chat con el pedido escrito y se descarga el PDF para que lo adjuntes.`
              : `${orden.proveedor.nombre} no tiene un celular válido cargado: descargá el PDF o completá el teléfono en su ficha.`}</p>
            <div className="grid gap-2">
              {numero && <a autoFocus href={enlaceWhatsApp(numero, texto!)} target="_blank" rel="noopener noreferrer" onClick={pdf} className={btnPrimary + " justify-center"}><MessageCircle className="size-4" /> Enviar por WhatsApp</a>}
              <button type="button" onClick={pdf} className={btnGhost + " justify-center bg-wash"}><FileText className="size-4" /> Solo descargar PDF</button>
            </div>
          </>
        )}
        {error && <p role="alert" className="text-sm text-[#c0392b]">{error}</p>}
        <button type="button" onClick={onClose} className={btnGhost + " w-full justify-center"}>Listo</button>
      </motion.div>
    </div>,
    document.body,
  );
}
