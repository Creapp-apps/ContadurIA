"use client";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-4">
      <div>
        <h1 className="text-2xl font-semibold leading-8">{title}</h1>
        {subtitle && <p className="text-ink-40">{subtitle}</p>}
      </div>
      {action && <div className="ml-auto flex items-center gap-2">{action}</div>}
    </div>
  );
}

const tonos = { blue: "bg-snow-blue", violet: "bg-snow-violet", gray: "bg-wash", green: "bg-snow-green", yellow: "bg-snow-yellow", red: "bg-snow-red" } as const;
export type Tono = keyof typeof tonos;

export function Stat({ label, value, hint, tone = "gray", i = 0 }: { label: string; value: React.ReactNode; hint?: string; tone?: Tono; i?: number }) {
  return (
    <motion.div initial={{ opacity: 0.5, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06, duration: 0.5, ease: [0.2, 0.8, 0.2, 1] }}
      whileHover={{ y: -3 }} className={cn("rounded-card px-5 py-[18px]", tonos[tone])}>
      <div className="font-semibold">{label}</div>
      <div className="text-2xl font-semibold leading-9 tabular-nums">{value}</div>
      {hint && <div className="text-xs text-ink-60">{hint}</div>}
    </motion.div>
  );
}

export function Badge({ tone = "gray", children }: { tone?: Tono; children: React.ReactNode }) {
  return <span className={cn("whitespace-nowrap rounded-full px-2 py-0.5 text-xs", tonos[tone])}>{children}</span>;
}

export function Segmented<T extends string>({ id, value, onChange, options }: { id: string; value: T; onChange: (v: T) => void; options: readonly (readonly [T, string])[] }) {
  return (
    <div className="flex rounded-lg bg-wash p-1">
      {options.map(([v, l]) => (
        <button key={v} type="button" onClick={() => onChange(v)} className={cn("group relative h-8 rounded-md px-3 text-sm outline-none transition-[color,transform] duration-200 focus-visible:ring-2 focus-visible:ring-[#c2410c]/40 active:scale-95", value === v ? "text-ink" : "text-ink-60 hover:text-[#c2410c]")}>
          {value === v
            ? <motion.span layoutId={id} transition={{ type: "spring", stiffness: 420, damping: 32 }} className="absolute inset-0 rounded-md bg-white shadow-sm transition-shadow duration-200 group-hover:shadow-[0_0_0_1px_rgba(194,65,12,.35),0_6px_14px_rgba(28,25,23,.12)]" />
            : <span aria-hidden className="absolute inset-0 rounded-md bg-[#c2410c]/0 transition-colors duration-200 group-hover:bg-[#c2410c]/[.07]" />}
          <span className="relative">{l}</span>
        </button>
      ))}
    </div>
  );
}

export function Empty({ icon: Icon, title, text, children }: { icon: React.ComponentType<{ className?: string; strokeWidth?: number }>; title: string; text: string; children?: React.ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="grid flex-1 place-items-center rounded-card bg-wash p-10 text-center">
      <div>
        <Icon className="mx-auto mb-3 size-8 text-ink-40" strokeWidth={1.5} />
        <p className="font-semibold">{title}</p>
        <p className="mb-4 text-ink-40">{text}</p>
        {children}
      </div>
    </motion.div>
  );
}

export const btnPrimary = "flex h-10 items-center justify-center gap-2 rounded-lg bg-ink px-4 font-medium text-white transition-[opacity,transform,box-shadow] duration-200 hover:-translate-y-px hover:shadow-[0_8px_18px_rgba(28,25,23,.25)] active:translate-y-0 active:scale-[.97] disabled:opacity-60 disabled:hover:translate-y-0 disabled:hover:shadow-none";
export const btnGhost = "flex h-10 items-center justify-center gap-2 rounded-lg px-4 text-ink-60 transition-[color,background-color,transform] duration-200 hover:bg-wash hover:text-ink active:scale-[.97]";
export const th = "px-3 py-2 text-left text-xs font-normal text-ink-40";
export const td = "px-3 py-3";
