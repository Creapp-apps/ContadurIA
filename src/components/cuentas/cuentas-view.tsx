"use client";
import { motion } from "motion/react";
import { BookOpen } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { RevisarCompra } from "@/components/facturas/revision";
import { Chips } from "@/components/comprobantes/visor";
import { abrirComprobantes } from "@/lib/visor-store";
import type { Chip } from "@/lib/orden-pago";
import { Empty, PageHeader, Segmented, td, th } from "@/components/ui/page";
import type { Movimiento, MovimientoSaldo } from "@/lib/cuenta";
import { Saldos } from "./saldos";
import type { Lote } from "@/lib/saldo-favor";
import { formatPesos } from "@/lib/pesos";
import { cn } from "@/lib/utils";

const fecha = (f: string) => f.split("-").reverse().join("/");
const saldoTexto = (s: number) => (s > 0.01 ? `Debés ${formatPesos(s)}` : s < -0.01 ? `A favor ${formatPesos(-s)}` : "Al día");
const tono = (s: number) => (s > 0.01 ? "text-[#c0392b]" : s < -0.01 ? "text-[#2563eb]" : "text-[#15803d]");

export function CuentasView({ chips, proveedores, movimientos, saldos: deNotas, lotes, puedeEscribir }: { chips: Record<string, Chip[]>; proveedores: { id: string; nombre: string }[]; movimientos: Movimiento[]; saldos: MovimientoSaldo[]; lotes: Lote[]; puedeEscribir: boolean }) {
  const [vista, setVista] = useState<"cuenta" | "saldos">("cuenta");
  // El último saldo de cada proveedor es el de hoy (vienen ordenados por fecha).
  const saldos = new Map(movimientos.map((m) => [m.proveedorId, m.saldo]));
  const faltan = new Map<string, Set<string>>();
  for (const m of movimientos) if (m.factura?.aviso?.startsWith("Falta f")) faltan.set(m.proveedorId, (faltan.get(m.proveedorId) ?? new Set()).add(m.pedidoId!));
  const conMovimientos = proveedores.filter((p) => saldos.has(p.id)).sort((a, b) => saldos.get(b.id)! - saldos.get(a.id)!);
  const [elegido, setElegido] = useState(conMovimientos[0]?.id ?? "");
  const filas = movimientos.filter((m) => m.proveedorId === elegido);
  const total = [...saldos.values()].reduce((s, v) => s + Math.max(v, 0), 0);

  return (
    <>
      <PageHeader title="Cuentas corrientes" subtitle={`Compras, pagos y facturas de cada proveedor · Total adeudado ${formatPesos(total)}`} />
      {conMovimientos.length === 0 ? <Empty icon={BookOpen} title="Todavía no hay movimientos" text="Cuando confirmes una compra o registres un pago, aparece acá." /> : <>
        <div role="group" aria-label="Proveedor" className="flex flex-wrap gap-2">
          {conMovimientos.map((p, i) => (
            <motion.button key={p.id} type="button" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 12) * 0.03 }} whileTap={{ scale: 0.96 }} aria-pressed={elegido === p.id} onClick={() => setElegido(p.id)}
              className={cn("min-w-44 rounded-xl border bg-white p-3 text-left transition-shadow", elegido === p.id ? "border-[#1c1917] shadow-[0_8px_20px_rgba(28,25,23,.14)]" : "border-line hover:border-ink-40")}>
              <span className="block truncate font-semibold">{p.nombre}</span>
              <span className={cn("block text-sm font-semibold tabular-nums", tono(saldos.get(p.id)!))}>{saldoTexto(saldos.get(p.id)!)}</span>
              {faltan.has(p.id) && <span className="mt-1 inline-block rounded-full bg-[#fef08a] px-2 py-0.5 text-[11px] font-semibold text-[#713f12]">Faltan {faltan.get(p.id)!.size === 1 ? "1 factura" : `${faltan.get(p.id)!.size} facturas`}</span>}
            </motion.button>
          ))}
        </div>
        <div className="self-start"><Segmented id="vista-cuenta" value={vista} onChange={setVista} options={[["cuenta", "Cuenta corriente"], ["saldos", "Saldos"]]} /></div>
        {vista === "saldos" ? <Saldos key={elegido} proveedorId={elegido} lotes={lotes.filter((l) => l.proveedor_id === elegido)} filas={deNotas.filter((s) => s.proveedorId === elegido)} saldoCuenta={saldos.get(elegido) ?? 0} puedeEscribir={puedeEscribir} /> : <motion.div key={elegido} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={{ type: "spring", stiffness: 380, damping: 30 }} className="overflow-x-auto rounded-card bg-wash p-2">
          <table className="w-full min-w-[820px]">
            <thead><tr><th className={th}>Fecha</th><th className={th}>Detalle</th><th className={th}>Comprobantes</th><th className={th + " text-right"}>Debe</th><th className={th + " text-right"}>Haber</th><th className={th + " text-right"}>Saldo</th></tr></thead>
            <tbody>
              {filas.map((m) => (
                <tr key={m.id} className="border-t border-line hover:bg-black/[.03]">
                  <td className={td + " whitespace-nowrap text-ink-60"}>{m.fecha ? fecha(m.fecha) : "—"}</td>
                  <td className={td}>{m.pedidoId && <Link href={`/pedidos/${m.pedidoId}`} className="mr-1.5 font-medium underline">#{String(m.orden).padStart(5, "0")}</Link>}{m.detalle}</td>
                  <td className={td}>
                    {!!chips[m.id]?.length && <div className="mb-1"><Chips chips={chips[m.id]} onAbrir={(tipo) => abrirComprobantes(m.tipo === "devolucion" ? { devolucionId: m.id.slice(2), tipo } : { pedidoId: m.pedidoId, pagoId: m.tipo === "compra" ? null : m.id.slice(2), tipo })} /></div>}
                    {m.factura?.nombre && <span className="block whitespace-nowrap">{m.factura.nombre}</span>}
                    {m.factura?.aviso && (m.factura.aviso.startsWith("Falta f")
                      ? <Link href="/facturas" className="inline-block rounded-full bg-[#fef08a] px-2 py-0.5 text-[11px] font-semibold text-[#713f12] hover:brightness-95">{m.factura.aviso}</Link>
                      : <span className={cn("text-xs", m.factura.nombre ? "font-semibold text-[#c0392b]" : "text-ink-40")}>{m.factura.aviso}</span>)}
                    {puedeEscribir && m.tipo === "compra" && m.factura?.nombre && <RevisarCompra pedidoId={m.pedidoId!} className="mt-1 flex items-center gap-1 text-xs font-semibold text-[#c2410c] hover:underline" />}
                  </td>
                  <td className={td + " text-right tabular-nums"}>{m.debe ? formatPesos(m.debe) : ""}</td>
                  <td className={td + " text-right tabular-nums text-[#15803d]"}>{m.haber ? formatPesos(m.haber) : ""}</td>
                  <td className={td + " text-right font-semibold tabular-nums " + tono(m.saldo)}>{formatPesos(m.saldo)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </motion.div>}
      </>}
    </>
  );
}
