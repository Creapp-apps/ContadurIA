"use client";
import { motion } from "motion/react";
import { CountUp } from "@/components/ui/count-up";
import { cn } from "@/lib/utils";

const bg = { blue: "bg-snow-blue", violet: "bg-snow-violet", gray: "bg-wash" } as const;
type Kpi = { label: string; value: number; decimals: number; prefix: string; suffix: string; delta: string; up: boolean | null; tone: keyof typeof bg };

export function KpiTile({ kpi, i }: { kpi: Kpi; i: number }) {
  return (
    <motion.div
      initial={{ opacity: 0.5, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: i * 0.07, duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }}
      whileHover={{ y: -4 }}
      className={cn("flex flex-col gap-2 whitespace-nowrap rounded-card px-5 py-[18px]", bg[kpi.tone])}
    >
      <div className="font-semibold">{kpi.label}</div>
      <div className="flex min-w-0 items-center justify-between text-2xl font-semibold leading-9">
        <CountUp value={kpi.value} decimals={kpi.decimals} prefix={kpi.prefix} suffix={kpi.suffix} />
        <small className="ml-2 truncate text-xs font-normal">{kpi.delta}{kpi.up === null ? "" : kpi.up ? " ↗" : " ↘"}</small>
      </div>
    </motion.div>
  );
}
