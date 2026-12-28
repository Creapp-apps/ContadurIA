"use client";
import { motion } from "motion/react";
import { formatPesos } from "@/lib/pesos";
import { useDolar } from "@/lib/use-dolar";
import { cn } from "@/lib/utils";

/** Dólar blue vendedor, siempre a la vista en el menú. `compacto`: barra inferior o menú colapsado. */
export function DolarIndicador({ compacto }: { compacto: boolean }) {
  const d = useDolar();
  if (!d) return null;
  const dif = d.anterior == null ? null : d.venta - d.anterior;
  const pct = dif == null ? "" : `${Math.abs((dif / d.anterior!) * 100).toLocaleString("es-AR", { maximumFractionDigits: 1 })}%`;
  const flecha = dif == null ? "" : dif > 0 ? "▲" : dif < 0 ? "▼" : "=";
  // Para quien paga, que suba es malo: rojo.
  const color = !dif ? "text-ink-40" : dif > 0 ? "text-[#c0392b]" : "text-[#15803d]";
  const titulo = `Dólar blue vendedor ${formatPesos(d.venta)}${dif == null ? "" : ` · ${dif > 0 ? "subió" : dif < 0 ? "bajó" : "sin cambios"}${dif ? ` ${formatPesos(Math.abs(dif))} (${pct})` : ""} contra el cierre anterior`} · actualizado ${new Date(d.actualizado).toLocaleString("es-AR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}`;
  return (
    <motion.div layout="position" title={titulo} aria-label={titulo} role="status"
      className={cn("flex-none rounded-xl bg-wash tabular-nums", compacto ? "px-1.5 py-1 text-center text-[10px] leading-tight" : "px-3 py-2")}>
      {compacto ? (
        <><b className="block text-[11px] font-semibold">{d.venta.toLocaleString("es-AR", { maximumFractionDigits: 0 })}</b><span className={color}>{flecha || "US$"}</span></>
      ) : (
        <>
          <span className="block text-xs text-ink-40">Dólar blue · venta</span>
          <span className="flex items-baseline gap-2"><b className="text-base font-semibold">{formatPesos(d.venta)}</b>{dif != null && <span className={cn("text-xs font-medium", color)}>{flecha} {pct}</span>}</span>
        </>
      )}
    </motion.div>
  );
}
