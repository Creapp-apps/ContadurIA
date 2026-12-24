"use client";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";

export function Card({ children, className, delay = 0.2 }: { children: React.ReactNode; className?: string; delay?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0.5, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.7, ease: [0.2, 0.8, 0.2, 1] }}
      whileHover={{ y: -3 }}
      className={cn("min-w-0 rounded-card bg-wash p-5", className)}
    >
      {children}
    </motion.div>
  );
}

export function CardHead({ title, hint, children }: { title: string; hint?: string; children?: React.ReactNode }) {
  return (
    <div className="mb-4 flex items-center gap-4">
      <b className="font-semibold">{title}</b>
      {hint && <span className="text-ink-40">{hint}</span>}
      {children && <div className="ml-auto">{children}</div>}
    </div>
  );
}
