"use client";
import { motion } from "motion/react";
import { BotonLink } from "@/components/ui/boton-link";
import { CountUp } from "@/components/ui/count-up";
import { formatARS } from "@/lib/format";
import { Card, CardHead } from "./card";

const COLORES = ["var(--c-calabaza)", "var(--c-virola)", "var(--c-cuero)", "var(--c-mano)", "var(--c-flete)", "var(--c-pack)", "var(--c-iibb)"];
export type Desglose = { label: string; value: number };

export function CostCard({ receta }: { receta: { nombre: string; producto: string; costo_unitario: number; desglose: Desglose[] } | null }) {
  if (!receta) {
    return (
      <Card>
        <CardHead title="Costo real de producción" />
        <div className="flex flex-col items-center gap-3 py-8 text-center text-ink-40"><p>Armá la receta de tu primer producto para ver cuánto cuesta fabricarlo.</p>
          <BotonLink href="/costos" variante="primario" flecha>Ir a costos</BotonLink></div>
      </Card>
    );
  }
  const partes = receta.desglose.filter((d) => d.value > 0);
  const total = partes.reduce((s, c) => s + c.value, 0) || 1;
  return (
    <Card>
      <CardHead title="Costo real de producción" hint={`${receta.producto} · por unidad`} />
      <div className="mb-3 flex items-baseline gap-2">
        <b className="text-[40px] font-semibold leading-[44px] tracking-tight"><CountUp value={receta.costo_unitario} prefix="$" /></b>
        <span className="text-lg text-ink-40">/unidad</span>
      </div>
      <div className="mb-3 flex h-7 gap-1">
        {partes.map((c, i) => (
          <motion.i key={c.label + i} style={{ flex: c.value / total, background: COLORES[i % COLORES.length], originX: 0 }} className="block rounded-lg" title={c.label}
            initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 1.2, delay: i * 0.1, ease: [0.2, 0.8, 0.2, 1] }} />
        ))}
      </div>
      <div className="grid grid-cols-4 gap-x-3 gap-y-2">
        {partes.slice(0, 8).map((c, i) => (
          <div key={c.label + i} className="flex min-w-0 flex-col text-xs text-ink-40">
            <span className="truncate"><i className="mr-1.5 inline-block size-1.5 rounded-full align-middle" style={{ background: COLORES[i % COLORES.length] }} />{c.label}</span>
            <b className="text-sm font-semibold text-ink">{formatARS(c.value)}</b>
          </div>
        ))}
      </div>
    </Card>
  );
}
