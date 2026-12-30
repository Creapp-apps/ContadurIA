import { td, th } from "@/components/ui/page";
import type { ProductoStock } from "@/lib/capas";
import { formatARS, formatNum } from "@/lib/format";
import { CONCEPTOS, periodo, type Metodo } from "@/lib/valuacion";
import { cn } from "@/lib/utils";

const cant = (n: number) => formatNum(n, n % 1 ? 2 : 0);
const der = td + " text-right tabular-nums", cab = th + " text-right";

/** Un renglón por producto con movimiento, más el total. Lo usan la pantalla, el PDF y el Excel. */
export function calcularCMV(productos: ProductoStock[], metodo: Metodo, desde: string, hasta: string) {
  const filas = productos.map((p) => ({ id: p.id, nombre: p.nombre, ...periodo(p.movimientos, metodo, desde, hasta) }))
    .filter((f) => f.ei.cantidad || f.compras.cantidad || f.produccion.cantidad || f.ef.cantidad);
  const total = Object.fromEntries(CONCEPTOS.map(([k]) => [k, { cantidad: filas.reduce((s, f) => s + f[k].cantidad, 0), valor: filas.reduce((s, f) => s + f[k].valor, 0) }])) as Record<(typeof CONCEPTOS)[number][0], { cantidad: number; valor: number }>;
  return { filas, total };
}

export function CostoVendido({ productos, metodo, desde, hasta }: { productos: ProductoStock[]; metodo: Metodo; desde: string; hasta: string }) {
  const { filas, total } = calcularCMV(productos, metodo, desde, hasta);
  if (desde > hasta) return <p role="alert" className="rounded-xl bg-snow-red px-4 py-2 text-sm text-[#c0392b]">La fecha “Desde” es posterior a “Hasta”.</p>;
  return (
    <>
      <div aria-label="Fórmula del costo de mercadería vendida" className="flex flex-wrap items-stretch gap-2">
        {CONCEPTOS.map(([k, l], i) => (
          <div key={k} className="flex flex-1 items-center gap-2">
            {i > 0 && <span aria-hidden className="text-2xl font-light text-ink-40">{["+", "+", "−", "="][i - 1]}</span>}
            <div className={cn("min-w-[150px] flex-1 rounded-card px-4 py-3", k === "cmv" ? "bg-[#1c1917] text-white" : "bg-wash")}>
              <p className={cn("text-xs font-medium", k === "cmv" ? "text-white/70" : "text-ink-60")}>{l}</p>
              <p className="text-xl font-semibold tabular-nums">{formatARS(total[k].valor)}</p>
              <p className={cn("text-xs tabular-nums", k === "cmv" ? "text-white/70" : "text-ink-40")}>{cant(total[k].cantidad)} unidades</p>
            </div>
          </div>
        ))}
      </div>
      {!filas.length ? <p className="rounded-xl bg-wash px-4 py-6 text-center text-sm text-ink-60">No hay mercadería ni movimientos en estas fechas.</p> : (
        <div className="overflow-x-auto rounded-card bg-wash p-2">
          <table className="w-full min-w-[760px]">
            <thead><tr><th className={th}>Producto</th>{CONCEPTOS.map(([k, l]) => <th key={k} className={cab}>{l}</th>)}</tr></thead>
            <tbody>{filas.map((f) => (
              <tr key={f.id} className="border-t border-line">
                <td className={td + " font-medium"}>{f.nombre}</td>
                {CONCEPTOS.map(([k]) => <td key={k} className={cn(der, k === "cmv" && "font-semibold")}>{formatARS(f[k].valor)}<span className="block text-xs font-normal text-ink-40">{cant(f[k].cantidad)} u.</span></td>)}
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      <p className="text-xs text-ink-40">Costo sin IVA, con envío. “Compras” incluye solo lo que pasó el control de calidad, por fecha del pedido, y los ajustes que sumaron stock. “Producción” es lo fabricado menos los insumos que consumió. El costo vendido incluye también bajas y ajustes que restaron.</p>
    </>
  );
}
