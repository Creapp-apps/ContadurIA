"use client";
import { motion } from "motion/react";
import { CountUp } from "@/components/ui/count-up";
import { costoUnidad } from "@/lib/mock-data";
import { formatARS } from "@/lib/format";
import { Card, CardHead } from "./card";

export function CostCard() {
  const total = costoUnidad.reduce((s, c) => s + c.value, 0);
  return (
    <Card>
      <CardHead title="Costo real de producción" hint="Mate imperial · por unidad" />
      <div className="mb-3 flex items-baseline gap-2">
        <b className="text-[40px] font-semibold leading-[44px] tracking-tight"><CountUp value={total} prefix="$" /></b>
        <span className="text-lg text-ink-40">/unidad</span>
        <em className="ml-auto rounded-full bg-snow-green px-2 text-xs not-italic">−2,3% vs. noviembre</em>
      </div>
      <div className="mb-3 flex h-7 gap-1">
        {costoUnidad.map((c, i) => (
          <motion.i key={c.label} style={{ flex: c.value, background: c.color, originX: 0 }} className="block rounded-lg"
            initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 1.2, delay: i * 0.1, ease: [0.2, 0.8, 0.2, 1] }} />
        ))}
      </div>
      <div className="grid grid-cols-4 gap-x-3 gap-y-2">
        {costoUnidad.map((c) => (
          <div key={c.label} className="flex flex-col text-xs text-ink-40">
            <span className="whitespace-nowrap"><i className="mr-1.5 inline-block size-1.5 rounded-full align-middle" style={{ background: c.color }} />{c.label}</span>
            <b className="text-sm font-semibold text-ink">{formatARS(c.value)}</b>
          </div>
        ))}
      </div>
    </Card>
  );
}
