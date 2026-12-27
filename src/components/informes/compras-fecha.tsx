"use client";
import Link from "next/link";
import { detalle, ESTADOS, type Resumen } from "@/lib/informes";
import { fechaLarga, formatARS, formatNum } from "@/lib/format";
import { td, th } from "@/components/ui/page";
import { cn } from "@/lib/utils";

const cant = (n: number) => formatNum(n, n % 1 ? 2 : 0);
const der = td + " text-right tabular-nums", cab = th + " text-right";

/** Las compras glosadas: un bloque por día y, adentro, un cuadro por pedido. */
export function ComprasPorFecha({ r, antiguasPrimero }: { r: Resumen; antiguasPrimero: boolean }) {
  const dias = [...new Set(r.pedidos.map((d) => d.p.fecha))].sort((a, b) => (antiguasPrimero ? a.localeCompare(b) : b.localeCompare(a)));
  return (
    <div className="space-y-6">
      {dias.map((dia) => {
        const pedidos = r.pedidos.filter((d) => d.p.fecha === dia).sort((a, b) => (antiguasPrimero ? a.p.numero - b.p.numero : b.p.numero - a.p.numero));
        return (
          <section key={dia} aria-label={`Compras del ${fechaLarga(dia)}`} className="space-y-3">
            <div className="flex items-baseline gap-3 border-b border-line pb-1">
              <h2 className="text-lg font-semibold">{fechaLarga(dia)}</h2>
              <span className="text-sm text-ink-40">{pedidos.length} {pedidos.length === 1 ? "pedido" : "pedidos"}</span>
              <b className="ml-auto tabular-nums">{formatARS(pedidos.reduce((s, d) => s + d.p.total, 0))}</b>
            </div>
            {pedidos.map((d) => (
              <article key={d.p.id} className="rounded-card bg-wash p-2">
                <header className="flex flex-wrap items-center gap-2 px-2 py-2 text-sm">
                  <Link href={`/pedidos/${d.p.id}`} className="font-semibold underline">Pedido #{String(d.p.numero).padStart(5, "0")}</Link>
                  <span>{d.p.proveedor}</span>
                  <span className="rounded-full bg-white px-2 py-0.5 text-xs">{ESTADOS[d.p.estado]}</span>
                  <span className={cn("ml-auto text-xs font-medium", d.saldo > 0 ? "text-[#c0392b]" : "text-[#15803d]")}>{d.saldo > 0 ? `Falta pagar ${formatARS(d.saldo)}` : "✓ Pagado"}</span>
                </header>
                <div className="overflow-x-auto rounded-lg bg-white">
                  <table className="w-full min-w-[760px]">
                    <thead><tr><th className={th}>Producto</th><th className={cab}>Cantidad</th><th className={cab}>Precio unit. sin IVA</th><th className={cab}>Mercadería</th><th className={cab}>IVA</th><th className={cab}>Envío</th><th className={cab}>Total</th></tr></thead>
                    <tbody>{detalle(d).map((l, i) => (
                      <tr key={i} className="border-t border-line">
                        <td className={td + " font-medium"}>{l.producto}</td><td className={der}>{cant(l.cantidad)}</td><td className={der}>{formatARS(l.unitario)}</td><td className={der}>{formatARS(l.neto)}</td>
                        <td className={der}>{formatARS(l.iva)}<span className="ml-1 text-xs text-ink-40">{l.alicuota ? `${formatNum(l.alicuota, l.alicuota % 1 ? 1 : 0)}%` : ""}</span></td><td className={der}>{formatARS(l.envio)}</td><td className={der + " font-semibold"}>{formatARS(l.total)}</td>
                      </tr>
                    ))}</tbody>
                    <tfoot><tr className="border-t-2 border-line font-semibold"><td className={td}>Total del pedido</td><td className={der}>{cant(d.unidades)}</td><td /><td className={der}>{formatARS(d.neto)}</td><td className={der}>{formatARS(d.iva)}</td><td className={der}>{formatARS(d.envio)}</td><td className={der}>{formatARS(d.p.total)}</td></tr></tfoot>
                  </table>
                </div>
                <p className="flex flex-wrap gap-x-4 px-2 pt-2 text-xs text-ink-60">
                  <span>Pagado {formatARS(Math.min(d.p.pagado, d.p.total))}</span>
                  {d.otros !== 0 && <span>Otros cargos {formatARS(d.otros)} (incluidos en el total)</span>}
                  {d.p.reclamos.map((c, i) => <span key={i} className="text-[#c0392b]">Reclamo: {cant(c.unidades)} × {c.producto} ({c.estado === "perdida" ? "pérdida" : c.estado})</span>)}
                </p>
              </article>
            ))}
          </section>
        );
      })}
    </div>
  );
}
