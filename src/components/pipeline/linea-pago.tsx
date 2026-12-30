"use client";
import { useRef } from "react";
import { numeroAPesos } from "@/components/ui/input-pesos";
import { formatARS } from "@/lib/format";
import { montoDe, pctDe } from "@/lib/porcentaje-pago";

const texto = (n: number) => `${n.toLocaleString("es-AR", { maximumFractionDigits: 2 })} %`;

/** Línea del 0 al 100 %: se arrastra el círculo y muestra porcentaje e importe. El importe exacto se puede tipear abajo. */
export function LineaPago({ pagado, saldo, monto, etiqueta, onChange }: { pagado: number; saldo: number; monto: number; etiqueta: string; onChange: (v: string) => void }) {
  const barra = useRef<HTMLDivElement>(null);
  const desde = pctDe(0, pagado, saldo), pct = pctDe(monto, pagado, saldo);
  const ir = (p: number) => { const m = montoDe(Math.max(desde, Math.min(100, p)), pagado, saldo); onChange(m > 0 ? numeroAPesos(m) : ""); };
  const enX = (x: number) => { const r = barra.current!.getBoundingClientRect(); ir(Math.round(((x - r.left) / r.width) * 100)); };
  const teclas: Record<string, number> = { ArrowRight: pct + 1, ArrowUp: pct + 1, ArrowLeft: pct - 1, ArrowDown: pct - 1, PageUp: pct + 10, PageDown: pct - 10, Home: desde, End: 100 };

  return (
    <div className="select-none">
      <p className="flex items-baseline gap-2 text-xs text-ink-60">
        <b className="text-lg font-semibold tabular-nums text-ink">{texto(pct)}</b> {etiqueta}
        <b className="ml-auto text-lg font-semibold tabular-nums text-[#15803d]">{formatARS(monto > 0 ? monto : 0)}</b>
      </p>
      <div role="slider" tabIndex={0} aria-label="Porcentaje a pagar" aria-valuemin={Math.round(desde)} aria-valuemax={100} aria-valuenow={Math.round(pct)} aria-valuetext={`${texto(pct)}, ${formatARS(monto > 0 ? monto : 0)}`}
        onKeyDown={(e) => { if (!(e.key in teclas)) return; e.preventDefault(); ir(Math.round(teclas[e.key])); }}
        onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); e.currentTarget.focus(); enX(e.clientX); }}
        onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) enX(e.clientX); }}
        className="group cursor-pointer touch-none px-3 py-3 outline-none">
        <div ref={barra} className="relative h-2 rounded-full bg-wash">
          <span className="absolute inset-y-0 left-0 rounded-full bg-[#86efac]" style={{ width: `${pct}%` }} />
          <span className="absolute inset-y-0 left-0 rounded-full bg-[#16a34a]" style={{ width: `${desde}%` }} />
          <span className="absolute top-1/2 size-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-[#16a34a] bg-white shadow-md transition-transform group-hover:scale-110 group-focus-visible:ring-4 group-focus-visible:ring-[#16a34a]/30 group-active:scale-125" style={{ left: `${pct}%` }} />
        </div>
      </div>
      <p className="flex justify-between text-[11px] text-ink-40"><span>{desde > 0 ? `Ya pagado ${texto(Math.round(desde))}` : "0 %"}</span><span>100 %</span></p>
    </div>
  );
}
