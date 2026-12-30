"use client";
import { useState } from "react";
import { DatePicker } from "@/components/ui/date-picker";
import { CostoVendido } from "./cmv";
import { InputMask } from "@/components/ui/input-mask";
import { inputCls } from "@/components/ui/fields";
import { Segmented, td, th } from "@/components/ui/page";
import { fechaCorta, formatARS, formatNum } from "@/lib/format";
import { parseNum } from "@/lib/num";
import { METODOS, valuar, type Metodo } from "@/lib/valuacion";

import type { ProductoStock } from "@/lib/capas";
const cant = (n: number) => formatNum(n, n % 1 ? 2 : 0);
const der = td + " text-right tabular-nums", cab = th + " text-right";
const AYUDA: Record<Metodo, string> = {
  ultimo: "El criterio oficial: todo lo que hay en stock vale lo último que se pagó por ese producto.",
  peps: "Primero entrado, primero salido: sale lo más viejo y en stock queda lo último que compraste.",
  ueps: "Último entrado, primero salido: sale lo más nuevo y en stock queda lo primero que compraste. Las NIIF (NIC 2) no lo admiten: consultalo con tu contador antes de usarlo en un balance.",
  ppp: "Promedio ponderado: cada compra recalcula un costo promedio, y con ese costo sale y queda todo.",
};

export const valuarTodo = (productos: ProductoStock[], metodo: Metodo, ventas: Record<string, string>) =>
  productos.map((p) => ({ ...p, ...valuar(p.movimientos, metodo, Math.max(0, parseNum(ventas[p.id] ?? "") || 0)) }));

export type Periodo = { modo: "periodo" | "actual"; desde: string; hasta: string };

export function ValuacionStock({ productos, metodo, onMetodo, ventas, onVentas, periodo, onPeriodo }: { periodo: Periodo; onPeriodo: (p: Periodo) => void; productos: ProductoStock[]; metodo: Metodo; onMetodo: (m: Metodo) => void; ventas: Record<string, string>; onVentas: (v: Record<string, string>) => void }) {
  const [abierto, setAbierto] = useState<string | null>(null);
  const filas = valuarTodo(productos, metodo, ventas);
  const total = (f: (x: (typeof filas)[number]) => number) => filas.reduce((s, x) => s + f(x), 0);
  return (
    <section aria-label="Valuación de stock" className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <Segmented id="metodo" value={metodo} onChange={onMetodo} options={METODOS.map(([v, l]) => [v, l] as [Metodo, string])} />
        <p className="max-w-xl text-xs text-ink-60">{AYUDA[metodo]}</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Segmented id="modo" value={periodo.modo} onChange={(modo) => onPeriodo({ ...periodo, modo })} options={[["periodo", "Por período"], ["actual", "Stock actual y simulador"]]} />
        {periodo.modo === "periodo" && <>
          <label className="flex items-center gap-2 text-xs text-ink-60">Desde <DatePicker aria-label="Desde" value={periodo.desde} onChange={(desde) => onPeriodo({ ...periodo, desde })} className="w-36" /></label>
          <label className="flex items-center gap-2 text-xs text-ink-60">Hasta <DatePicker aria-label="Hasta" value={periodo.hasta} onChange={(hasta) => onPeriodo({ ...periodo, hasta })} className="w-36" /></label>
        </>}
      </div>
      {periodo.modo === "periodo" ? <CostoVendido productos={productos} metodo={metodo} desde={periodo.desde} hasta={periodo.hasta} /> : <>
      <p className="rounded-xl bg-wash px-4 py-2 text-xs text-ink-60">“Salidas” incluye las ventas registradas. En “Simular venta” podés probar cuántas unidades más venderías: no se guarda nada ni se toca el stock.</p>
      <div className="overflow-x-auto rounded-card bg-wash p-2">
        <table className="w-full min-w-[800px]">
          <thead><tr><th className={th}>Producto</th><th className={cab}>Simular venta</th><th className={cab}>Salidas</th><th className={cab}>Costo de lo que salió</th><th className={cab}>En stock</th><th className={cab}>Costo unit.</th><th className={cab}>Valor del stock</th></tr></thead>
          {filas.map((f) => (
            <tbody key={f.id} className="border-t border-line">
              <tr>
                <td className={td}><button type="button" aria-expanded={abierto === f.id} onClick={() => setAbierto(abierto === f.id ? null : f.id)} className="font-medium underline">{f.nombre}</button></td>
                <td className={der}><div className="ml-auto w-24"><InputMask mascara="cantidad" aria-label={`Unidades vendidas de ${f.nombre}`} value={ventas[f.id] ?? ""} placeholder="0" onChange={(e) => onVentas({ ...ventas, [f.id]: e.target.value })} className={inputCls + " h-8 text-right tabular-nums"} /></div></td>
                <td className={der}>{cant(f.vendidas)}</td><td className={der}>{formatARS(f.costoSalidas)}</td><td className={der}>{cant(f.cantidad)}</td><td className={der}>{formatARS(f.unitario)}</td><td className={der + " font-semibold"}>{formatARS(f.valor)}</td>
              </tr>
              {f.simuladas.length > 0 && (
                <tr><td colSpan={7} className="px-3 pb-3">
                  <div role="status" className="rounded-lg border border-[#2a78d6]/30 bg-white p-3 text-sm tabular-nums">
                    <p className="mb-1 font-medium">Cómo se arma el costo de {cant(f.simuladas.reduce((s, u) => s + u.cantidad, 0))} {f.nombre} vendidas</p>
                    {f.simuladas.map((u, i) => (
                      <p key={i} className="flex gap-3"><span className="w-56 text-ink-60">{metodo === "ppp" ? "Costo promedio" : `Compra del ${fechaCorta(u.fecha)}${u.orden ? ` · #${String(u.orden).padStart(5, "0")}` : ""}`}</span><span className="w-40">{cant(u.cantidad)} × {formatARS(u.costo)}</span><span className="ml-auto">{formatARS(u.cantidad * u.costo)}</span></p>
                    ))}
                    <p className="mt-1 flex border-t border-line pt-1 font-semibold">Costo de lo vendido<span className="ml-auto">{formatARS(f.simuladas.reduce((s, u) => s + u.cantidad * u.costo, 0))}</span></p>
                    {parseNum(ventas[f.id] ?? "") > f.simuladas.reduce((s, u) => s + u.cantidad, 0) && <p className="mt-1 text-xs text-[#c0392b]">No alcanza el stock: solo se calculan las unidades que hay.</p>}
                  </div>
                </td></tr>
              )}
              {abierto === f.id && (
                <tr><td colSpan={7} className="px-3 pb-3">
                  <div className="rounded-lg bg-white p-3 text-sm">
                    <p className="mb-1 font-medium">Entradas y salidas por fecha</p>
                    {[...f.movimientos].sort((a, b) => a.fecha.localeCompare(b.fecha)).map((m, i) => (
                      <p key={i} className="flex gap-3 tabular-nums"><span className="w-20 text-ink-40">{fechaCorta(m.fecha)}</span><span className="w-20">{m.orden ? `#${String(m.orden).padStart(5, "0")}` : m.ref ? "Venta" : "Ajuste"}</span><span>{m.cantidad > 0 ? "Entran" : "Salen"} {cant(Math.abs(m.cantidad))}{m.cantidad > 0 && ` a ${formatARS(m.costo)}`}</span></p>
                    ))}
                    <p className="mb-1 mt-3 font-medium">Queda en stock</p>
                    {f.capas.length ? f.capas.map((c, i) => (
                      <p key={i} className="flex gap-3 tabular-nums"><span className="w-20 text-ink-40">{metodo === "ppp" ? "Promedio" : fechaCorta(c.fecha)}</span><span className="w-20">{c.orden ? `#${String(c.orden).padStart(5, "0")}` : ""}</span><span>{cant(c.cantidad)} a {formatARS(c.costo)}</span></p>
                    )) : <p className="text-ink-40">Sin unidades.</p>}
                  </div>
                </td></tr>
              )}
            </tbody>
          ))}
          <tfoot><tr className="border-t-2 border-line font-semibold"><td className={td}>Total</td><td /><td className={der}>{cant(total((x) => x.vendidas))}</td><td className={der}>{formatARS(total((x) => x.costoSalidas))}</td><td className={der}>{cant(total((x) => x.cantidad))}</td><td /><td className={der}>{formatARS(total((x) => x.valor))}</td></tr></tfoot>
        </table>
      </div>
      <p className="text-xs text-ink-40">Costo sin IVA, con envío y otros cargos. Entra solo lo que pasó el control de calidad.</p>
      </>}
    </section>
  );
}
