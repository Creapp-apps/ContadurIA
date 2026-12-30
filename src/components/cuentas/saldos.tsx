"use client";
import { motion } from "motion/react";
import { PiggyBank } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { aplicarSaldo } from "@/app/(app)/cuentas/actions";
import { btnPrimary, Empty, td, th } from "@/components/ui/page";
import type { MovimientoSaldo } from "@/lib/cuenta";
import { formatPesos } from "@/lib/pesos";
import { cn } from "@/lib/utils";

const fecha = (f: string) => (f ? f.split("-").reverse().join("/") : "—");

/** Saldo de las notas de crédito de un proveedor: cuánto entró, en qué se usó y cuánto queda. */
export function Saldos({ filas, saldoCuenta, puedeEscribir }: { filas: MovimientoSaldo[]; saldoCuenta: number; puedeEscribir: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [aviso, setAviso] = useState<string | null>(null);
  const disponible = filas.at(-1)?.disponible ?? 0;
  const usar = () => start(async () => {
    setAviso(null);
    let total = 0;
    for (const id of new Set(filas.map((f) => f.notaId))) {
      const r = await aplicarSaldo(id);
      if (!r.ok) { setAviso(r.error); return; }
      total += r.aplicado;
    }
    setAviso(total > 0 ? `Se descontaron ${formatPesos(total)} de la deuda.` : "No hay deuda en pesos pendiente para descontar.");
    router.refresh();
  });
  return (
    <motion.div initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={{ type: "spring", stiffness: 380, damping: 30 }} className="space-y-3">
      <div className="flex flex-wrap items-center gap-3 rounded-xl bg-wash p-3 text-sm">
        <p>Sin usar de notas de crédito: <b className="tabular-nums">{formatPesos(disponible)}</b></p>
        {saldoCuenta < -0.01 && <p className="text-[#2563eb]">Saldo total a favor en la cuenta: <b className="tabular-nums">{formatPesos(-saldoCuenta)}</b></p>}
        {puedeEscribir && disponible > 0.01 && <button type="button" disabled={pending} onClick={usar} className={btnPrimary + " ml-auto disabled:opacity-50"}>{pending ? "Descontando…" : "Descontar de la deuda"}</button>}
      </div>
      {aviso && <p role="status" className="rounded-lg border border-[#d97706] bg-[#fef3c7] px-3 py-2 text-sm text-[#92400e]">{aviso}</p>}
      {!filas.length ? <Empty icon={PiggyBank} title="Sin movimientos de saldo" text="Cuando cargues una nota de crédito de este proveedor, acá vas a ver en qué se usó." /> : (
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
