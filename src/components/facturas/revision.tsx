"use client";
import { motion } from "motion/react";
import { CircleCheck, OctagonAlert, ScanSearch, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { revisarCompra, type Revision } from "@/app/(app)/facturas/actions";
import { Drawer } from "@/components/ui/drawer";
import { btnGhost } from "@/components/ui/page";
import { cn } from "@/lib/utils";

/** Botón «Revisar con IA» y el panel con lo que no cierra entre pedido, factura y pagos. */
export function RevisarCompra({ pedidoId, className }: { pedidoId: string; className?: string }) {
  const [abierto, setAbierto] = useState(false);
  const [r, setR] = useState<Revision | null>(null);
  const revisar = async () => { setAbierto(true); setR(null); setR(await revisarCompra(pedidoId).catch(() => ({ ok: false as const, error: "No pudimos revisar. Probá de nuevo." }))); };
  return (
    <>
      <button type="button" onClick={() => void revisar()} className={className ?? btnGhost + " bg-wash"}><ScanSearch className="size-4" /> Revisar con IA</button>
      <Drawer open={abierto} onClose={() => setAbierto(false)} title="Control cruzado" subtitle={r?.ok ? `${r.ordenes} · ${r.facturas}` : "Pedido, factura y pagos"} width={520}>
        <div className="flex-1 space-y-2 overflow-auto px-6 pb-6 text-left">
          {!r && <div role="status" className="grid place-items-center gap-3 py-16 text-ink-60">
            <motion.span animate={{ scale: [1, 1.2, 1], rotate: [0, -8, 8, 0] }} transition={{ duration: 1.4, repeat: Infinity }} className="grid size-14 place-items-center rounded-2xl bg-[#c2410c]/10 text-[#c2410c]"><ScanSearch className="size-7" /></motion.span>
            Cruzando pedido, factura y pagos…
          </div>}
          {r && !r.ok && <p role="alert" className="rounded-xl bg-snow-red p-3 text-sm text-[#c0392b]">{r.error}</p>}
          {r?.ok && r.hallazgos.length === 0 && <motion.p initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="flex items-center gap-2 rounded-xl bg-snow-green p-4 font-semibold text-[#15803d]"><CircleCheck className="size-5" /> Todo coincide.</motion.p>}
          {r?.ok && r.hallazgos.map((h, i) => (
            <motion.div key={i} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.06, type: "spring", stiffness: 380, damping: 28 }}
              className={cn("flex gap-3 rounded-xl border p-3", h.nivel === "error" ? "border-[#c0392b]/50 bg-[#c0392b]/[.06]" : "border-[#eab308]/60 bg-[#fef9c3]")}>
              {h.nivel === "error" ? <OctagonAlert className="size-5 flex-none text-[#c0392b]" /> : <TriangleAlert className="size-5 flex-none text-[#a16207]" />}
              <div><p className={cn("text-sm font-semibold", h.nivel === "error" ? "text-[#c0392b]" : "text-[#713f12]")}>{h.titulo}</p><p className="text-sm text-ink-60">{h.detalle}</p></div>
            </motion.div>
          ))}
          {r?.ok && <p className="pt-2 text-xs text-ink-40">{r.conIA ? "La IA emparejó los renglones escritos distinto. " : ""}Los importes los calcula el sistema. Verificá contra la factura antes de reclamar.</p>}
        </div>
      </Drawer>
    </>
  );
}
