"use client";
import { motion } from "motion/react";
import { PiggyBank } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { aplicarFavor, vincularNota } from "@/app/(app)/cuentas/actions";
import { Select } from "@/components/ui/select";
import { detalleLote, favorDe, type Lote } from "@/lib/saldo-favor";
import { btnPrimary, Empty, td, th } from "@/components/ui/page";
import type { MovimientoSaldo } from "@/lib/cuenta";
import { formatPesos } from "@/lib/pesos";
import { cn } from "@/lib/utils";

const fecha = (f: string) => (f ? f.split("-").reverse().join("/") : "—");

/** Saldo a favor de un proveedor: de dónde salió, en qué se usó y cuánto queda. */
export function Saldos({ proveedorId, lotes, filas, saldoCuenta, puedeEscribir }: { proveedorId: string; lotes: Lote[]; filas: MovimientoSaldo[]; saldoCuenta: number; puedeEscribir: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [aviso, setAviso] = useState<string | null>(null);
  const disponible = favorDe(lotes, proveedorId);
  const usar = () => start(async () => {
    setAviso(null);
    const r = await aplicarFavor(proveedorId);
    if (!r.ok) { setAviso(r.error); return; }
    setAviso(r.aplicado > 0 ? `Se descontaron ${formatPesos(r.aplicado)} de la deuda.` : "No hay deuda en pesos pendiente para descontar.");
    router.refresh();
  });
  // Un descuento de reclamo y la nota de crédito que manda el proveedor son la misma plata.
  const notas = lotes.filter((l) => l.tipo === "nota");
  const reclamos = notas.length ? lotes.filter((l) => l.tipo === "reclamo") : [];
  const vincular = (notaId: string, origenId: string) => start(async () => {
    setAviso(null);
    const r = await vincularNota(notaId, "reclamo", origenId);
    if (!r.ok) { setAviso(r.error); return; }
    setAviso("Listo: se cuenta una sola vez.");
    router.refresh();
  });
  return (
    <motion.div initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={{ type: "spring", stiffness: 380, damping: 30 }} className="space-y-3">
      <div className="flex flex-wrap items-center gap-3 rounded-xl bg-wash p-3 text-sm">
        <p>Saldo a favor sin usar: <b className="tabular-nums">{formatPesos(disponible)}</b></p>
        {saldoCuenta < -0.01 && <p className="text-[#2563eb]">Saldo total a favor en la cuenta: <b className="tabular-nums">{formatPesos(-saldoCuenta)}</b></p>}
        {puedeEscribir && disponible > 0.01 && <button type="button" disabled={pending} onClick={usar} className={btnPrimary + " ml-auto disabled:opacity-50"}>{pending ? "Descontando…" : "Descontar de la deuda"}</button>}
      </div>
      {puedeEscribir && reclamos.map((l) => (
        <div key={l.origen_id} className="flex flex-wrap items-center gap-2 rounded-xl border border-[#d97706] bg-[#fef3c7] p-3 text-sm text-[#92400e]">
          <p className="min-w-0 flex-1">{detalleLote(l)}: <b className="tabular-nums">{formatPesos(l.total)}</b>. ¿Ya está en una nota de crédito? Vinculalo para no contarlo dos veces.</p>
          <div className="w-56"><Select aria-label={`Nota de crédito de ${detalleLote(l)}`} value="" onChange={(v) => v && vincular(v, l.origen_id)} placeholder="Elegí la nota" options={notas.map((n) => [n.origen_id, detalleLote(n)] as const)} /></div>
        </div>
      ))}
      {aviso && <p role="status" className="rounded-lg border border-[#d97706] bg-[#fef3c7] px-3 py-2 text-sm text-[#92400e]">{aviso}</p>}
      {!filas.length ? <Empty icon={PiggyBank} title="Sin movimientos de saldo" text="Las notas de crédito, los descuentos por reclamos y lo pagado de más aparecen acá." /> : (
        <div className="overflow-x-auto rounded-card bg-wash p-2">
          <table className="w-full min-w-[520px]">
            <thead><tr><th className={th}>Fecha</th><th className={th}>Movimiento</th><th className={th + " text-right"}>Importe</th><th className={th + " text-right"}>Queda</th></tr></thead>
            <tbody>{filas.map((f) => (
              <tr key={f.id} className="border-t border-line">
                <td className={td + " whitespace-nowrap text-ink-60"}>{fecha(f.fecha)}</td>
                <td className={td}>{f.detalle}</td>
                <td className={cn(td, "text-right tabular-nums", f.monto > 0 ? "text-[#2563eb]" : "text-[#15803d]")}>{f.monto > 0 ? "+" : "−"}{formatPesos(Math.abs(f.monto))}</td>
                <td className={td + " text-right font-semibold tabular-nums"}>{formatPesos(f.disponible)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </motion.div>
  );
}
