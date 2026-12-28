"use client";
import { AnimatePresence, motion } from "motion/react";
import { ClipboardList, Plus } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Badge, Empty, PageHeader, Segmented, Stat, btnPrimary, td, th, type Tono } from "@/components/ui/page";
import { fechaCorta, formatARS } from "@/lib/format";

export type FilaPedido = { id: string; numero: number; fecha: string; estado: string; total: number; proveedor: string; finalizado: boolean };
export const ESTADOS: Record<string, [string, Tono]> = {
  borrador: ["En proceso", "blue"], confirmado: ["En proceso", "blue"], en_camino: ["En camino", "yellow"], recibido: ["Recibido", "green"], anulado: ["Anulado", "red"],
};

export function PedidosView({ filas, puedeEscribir }: { filas: FilaPedido[]; puedeEscribir: boolean }) {
  const [filtro, setFiltro] = useState<string>("todos");
  const visibles = useMemo(() => filas.filter((f) => filtro === "todos" || (filtro === "finalizado" && f.finalizado) || f.estado === filtro || (filtro === "borrador" && f.estado === "confirmado")), [filas, filtro]);
  const porRecibir = filas.filter((f) => f.estado === "en_camino");
  const total = (xs: FilaPedido[]) => xs.reduce((s, f) => s + f.total, 0);

  return (
    <>
      <PageHeader title="Pedidos de compra" subtitle={`${filas.length} ${filas.length === 1 ? "pedido" : "pedidos"}`}
        action={puedeEscribir && <Link href="/pedidos/nuevo" className={btnPrimary}><Plus className="size-4" /> Nuevo pedido</Link>} />
      <div className="grid grid-cols-4 gap-4">
        <Stat i={0} tone="blue" label="Por recibir" value={porRecibir.length} hint={formatARS(total(porRecibir))} />
        <Stat i={1} label="En proceso" value={filas.filter((f) => f.estado === "borrador" || f.estado === "confirmado").length} />
        <Stat i={2} tone="green" label="Recibidos" value={filas.filter((f) => f.estado === "recibido").length} hint={formatARS(total(filas.filter((f) => f.estado === "recibido")))} />
        <Stat i={3} tone="violet" label="Total comprometido" value={formatARS(total(filas.filter((f) => ["confirmado", "en_camino", "recibido"].includes(f.estado))))} />
      </div>
      <Segmented id="filtro-pedidos" value={filtro} onChange={setFiltro}
        options={[["todos", "Todos"], ["borrador", "En proceso"], ["en_camino", "En camino"], ["recibido", "Recibidos"], ["finalizado", "Finalizados"], ["anulado", "Anulados"]]} />
      {filas.length === 0 ? (
        <Empty icon={ClipboardList} title="Todavía no hay pedidos" text="Cargá el primero: el costo real se calcula solo.">
          {puedeEscribir && <Link href="/pedidos/nuevo" className={btnPrimary + " mx-auto w-fit"}>Nuevo pedido</Link>}
        </Empty>
      ) : (
        <div className="overflow-x-auto rounded-card bg-wash p-2">
          <table className="w-full min-w-[720px]">
            <thead><tr><th className={th}>N°</th><th className={th}>Fecha</th><th className={th}>Proveedor</th><th className={th}>Estado</th><th className={th + " text-right"}>Total</th></tr></thead>
            <tbody>
              <AnimatePresence initial>
                {visibles.map((f, i) => {
                  const [label, tone]: [string, Tono] = f.finalizado ? ["Finalizado", "violet"] : ESTADOS[f.estado] ?? [f.estado, "gray"];
                  return (
                    <motion.tr key={f.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ delay: Math.min(i, 12) * 0.03 }}
                      className="relative border-t border-line transition-colors hover:bg-black/[.03]">
                      <td className={td + " tabular-nums"}><Link href={`/pedidos/${f.id}`} className="inline-flex rounded-md bg-wash px-2 py-0.5 font-medium transition-colors duration-200 after:absolute after:inset-0 hover:bg-[#c2410c] hover:text-white">{String(f.numero).padStart(5, "0")}</Link></td>
                      <td className={td}>{fechaCorta(f.fecha)}</td>
                      <td className={td}>{f.proveedor}</td>
                      <td className={td}><Badge tone={tone}>{label}</Badge></td>
                      <td className={td + " text-right tabular-nums"}>{formatARS(f.total)}</td>
                    </motion.tr>
                  );
                })}
              </AnimatePresence>
            </tbody>
          </table>
          {visibles.length === 0 && <p className="p-8 text-center text-ink-40">{filtro === "finalizado" ? "Todavía no hay órdenes finalizadas: se cierran cuando pasan el control de calidad sin reclamos abiertos." : "No hay pedidos con ese estado."}</p>}
          {filtro === "finalizado" && visibles.length > 0 && (
            <p className="flex justify-between border-t border-line px-3 py-3 font-semibold tabular-nums">
              <span>{visibles.length} {visibles.length === 1 ? "orden finalizada" : "órdenes finalizadas"}</span><span>{formatARS(total(visibles))}</span>
            </p>
          )}
        </div>
      )}
    </>
  );
}
