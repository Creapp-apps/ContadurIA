"use client";
import { motion } from "motion/react";
import { TriangleAlert } from "lucide-react";

export const justificado = (texto: string) => texto.trim().length >= 5;

/** Campo obligatorio cuando se toca algo fuera de lo normal. Lo escrito queda en el historial del pedido. */
export function Justificacion({ titulo, value, onChange }: { titulo: string; value: string; onChange: (v: string) => void }) {
  return (
    <motion.div role="alert" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1, x: [0, -6, 6, -3, 3, 0] }} transition={{ duration: 0.45 }}
      className="space-y-2 rounded-xl border-2 border-[#c0392b]/60 bg-[#c0392b]/[.06] p-3">
      <p className="flex items-center gap-2 text-sm font-semibold text-[#c0392b]"><TriangleAlert className="size-5 flex-none" /> {titulo}</p>
      <textarea aria-label="Justificación" rows={2} maxLength={400} value={value} onChange={(e) => onChange(e.target.value)} placeholder="¿Por qué? Ej.: me olvidé de marcarlo a tiempo"
        className="w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-[#c0392b]/30" />
      <p className="text-xs text-ink-60">Queda registrado en el historial con tu nombre y la fecha.</p>
    </motion.div>
  );
}
