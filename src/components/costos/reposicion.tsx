import Link from "next/link";
import { Badge, td, th } from "@/components/ui/page";
import { fechaLarga, formatNum } from "@/lib/format";
import { formatPesos } from "@/lib/pesos";
import { variacion, type Comparacion } from "@/lib/reposicion";

export function Reposicion({ filas }: { filas: Comparacion[] }) {
  if (!filas.length) return null;
  const subieron = filas.filter((f) => variacion(f) > 0).length;
  return (
    <section className="rounded-card bg-wash p-4">
      <div className="mb-2 flex flex-wrap items-baseline gap-x-3">
        <h2 className="font-semibold">Costo de reposición</h2>
        <p className="text-xs text-ink-40">Última compra de cada producto contra el precio vigente en la lista del proveedor, ambos con IVA.</p>
        {subieron > 0 && <span className="ml-auto"><Badge tone="red">{subieron} {subieron === 1 ? "producto subió" : "productos subieron"}</Badge></span>}
      </div>
      <div className="max-h-96 overflow-auto">
        <table className="w-full min-w-[720px]">
          <thead className="sticky top-0 bg-wash"><tr><th className={th}>Producto</th><th className={th}>Proveedor</th><th className={th + " text-right"}>Histórico (pagado)</th><th className={th + " text-right"}>Reposición (lista)</th><th className={th + " text-right"}>Variación</th></tr></thead>
          <tbody>
            {filas.map((f) => {
              const v = variacion(f);
              return (
                <tr key={`${f.proveedorId}|${f.codigo}|${f.producto}`} className="border-t border-line">
                  <td className={td}>{f.producto}{f.codigo && <span className="ml-2 text-xs text-ink-40">{f.codigo}</span>}</td>
                  <td className={td + " text-ink-60"}>{f.proveedor}</td>
                  <td className={td + " text-right tabular-nums"}>{formatPesos(f.precio)}<Link href={`/pedidos/${f.pedidoId}`} className="block text-xs text-ink-40 underline-offset-2 hover:underline">{fechaLarga(f.fecha)} · #{String(f.orden).padStart(5, "0")}</Link></td>
                  <td className={td + " text-right font-medium tabular-nums"}>{f.reposicion == null ? <span className="font-normal text-ink-40">Sin precio en lista</span> : formatPesos(f.reposicion)}</td>
                  <td className={td + " text-right"}>{f.reposicion == null ? "—" : <Badge tone={v > 0 ? "red" : v < 0 ? "green" : "gray"}>{v > 0 ? "+" : ""}{formatNum(v * 100, 1)}%</Badge>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
