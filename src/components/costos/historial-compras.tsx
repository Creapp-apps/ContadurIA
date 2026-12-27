"use client";
import { ChevronDown, Download, ReceiptText } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { comprasDetalle } from "@/app/(app)/costos/compras-actions";
import { DatePicker } from "@/components/ui/date-picker";
import { btnPrimary, Empty, Stat } from "@/components/ui/page";
import { avisar } from "@/lib/confirmar";
import { exportarCompras } from "./exportar-compras";
import { Reposicion } from "./reposicion";
import type { Comparacion } from "@/lib/reposicion";
import { Select } from "@/components/ui/select";
import { fechaCorta, MESES } from "@/lib/format";
import { formatPesos } from "@/lib/pesos";
import { cn } from "@/lib/utils";

export type Compra = { id: string; numero: number; fecha: string; total: number; proveedorId: string; proveedor: string };

const nombreMes = (m: string) => `${MESES[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`;
// En centavos para que las sumas no arrastren decimales de punto flotante.
const sumar = (l: Compra[]) => l.reduce((s, c) => s + Math.round(c.total * 100), 0) / 100;

export function HistorialCompras({ compras, reposicion }: { compras: Compra[]; reposicion: Comparacion[] }) {
  const [proveedor, setProveedor] = useState("");
  const [abierto, setAbierto] = useState<string | null | undefined>(undefined); // undefined = el mes más reciente
  const proveedores = useMemo(() => [...new Map(compras.map((c) => [c.proveedorId, c.proveedor]))].sort((a, b) => a[1].localeCompare(b[1])), [compras]);
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [exportando, setExportando] = useState(false);
  const filtradas = compras.filter((c) => (!proveedor || c.proveedorId === proveedor) && (!desde || c.fecha >= desde) && (!hasta || c.fecha <= hasta));

  async function exportar() {
    setExportando(true);
    try {
      const r = await comprasDetalle({ desde, hasta, proveedorId: proveedor });
      if (!r.ok) await avisar("No se pudo exportar", r.error);
      else await exportarCompras(r.filas, r.ordenes);
    } catch { await avisar("No se pudo exportar", "Probá de nuevo en unos segundos."); }
    finally { setExportando(false); }
  }
  const meses = [...new Set(filtradas.map((c) => c.fecha.slice(0, 7)))].sort().reverse()
    .map((mes) => { const ordenes = filtradas.filter((c) => c.fecha.startsWith(mes)); return { mes, ordenes, total: sumar(ordenes) }; });
  const actual = abierto === undefined ? meses[0]?.mes : abierto;

  if (!compras.length) return <Empty icon={ReceiptText} title="Todavía no hay compras recibidas" text="Cuando marques un pedido como recibido, aparece acá sumado en su mes." />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-4">
        <Select value={proveedor} onChange={(v) => { setProveedor(v); setAbierto(undefined); }} options={proveedores} placeholder="Todos los proveedores" className="w-64" aria-label="Proveedor" />
        <label className="text-xs text-ink-60">Desde<DatePicker value={desde} onChange={(v) => { setDesde(v); setAbierto(undefined); }} className="mt-1 w-40" aria-label="Desde" /></label>
        <label className="text-xs text-ink-60">Hasta<DatePicker value={hasta} onChange={(v) => { setHasta(v); setAbierto(undefined); }} className="mt-1 w-40" aria-label="Hasta" /></label>
        <button type="button" onClick={exportar} disabled={exportando || !filtradas.length} className={btnPrimary + " ml-auto"}><Download className="size-4" /> {exportando ? "Exportando…" : "Exportar a Excel"}</button>
        <p className="w-full text-ink-40">Pedidos recibidos, por fecha de recepción. Totales de lo recibido, con IVA, envío e impuestos.</p>
      </div>
      <div className="grid grid-cols-3 gap-4">
        <Stat label="Total comprado" value={formatPesos(sumar(filtradas))} tone="blue" />
        <Stat label="Órdenes recibidas" value={filtradas.length} i={1} />
        <Stat label="Promedio por mes con compras" value={formatPesos(meses.length ? Math.round(sumar(filtradas) / meses.length) : 0)} i={2} />
      </div>
      {/* Precio actual: sigue el filtro de proveedor, no el de fechas. */}
      <Reposicion filas={reposicion.filter((r) => !proveedor || r.proveedorId === proveedor)} />
      <ul className="space-y-2">
        {meses.map((m) => (
          <li key={m.mes} className="rounded-card bg-wash">
            <button type="button" aria-expanded={actual === m.mes} onClick={() => setAbierto(actual === m.mes ? null : m.mes)} className="flex w-full items-center gap-3 p-4 text-left">
              <ChevronDown className={cn("size-4 text-ink-40 transition-transform", actual === m.mes && "rotate-180")} />
              <b className="font-semibold capitalize">{nombreMes(m.mes)}</b>
              <span className="text-xs text-ink-40">{m.ordenes.length} {m.ordenes.length === 1 ? "orden" : "órdenes"}</span>
              <span className="ml-auto text-lg font-semibold tabular-nums">{formatPesos(m.total)}</span>
            </button>
            {actual === m.mes && (
              <ul className="px-4 pb-3">
                {m.ordenes.map((o) => (
                  <li key={o.id} className="border-t border-line">
                    <Link href={`/pedidos/${o.id}`} className="flex items-center gap-4 rounded-lg px-2 py-2.5 hover:bg-black/[.03]">
                      <span className="w-16 text-ink-40 tabular-nums">#{String(o.numero).padStart(5, "0")}</span>
                      <span className="w-16 text-ink-60">{fechaCorta(o.fecha)}</span>
                      <span className="min-w-0 flex-1 truncate">{o.proveedor}</span>
                      <span className="tabular-nums">{formatPesos(o.total)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
