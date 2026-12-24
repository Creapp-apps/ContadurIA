"use client";
import { motion } from "motion/react";

const W = 520, H = 165, P = { l: 8, r: 8, t: 10, b: 22 };

function path(vals: number[], max: number) {
  const x = (i: number) => P.l + (i * (W - P.l - P.r)) / (vals.length - 1);
  const y = (v: number) => H - P.b - (v / max) * (H - P.t - P.b);
  let d = `M${x(0)},${y(vals[0])}`;
  for (let i = 1; i < vals.length; i++) {
    const m = (x(i - 1) + x(i)) / 2;
    d += ` C${m},${y(vals[i - 1])} ${m},${y(vals[i])} ${x(i)},${y(vals[i])}`;
  }
  return { d, last: [x(vals.length - 1), y(vals[vals.length - 1])] as const };
}

export function LineChart({ serieA, serieB, labels }: { serieA: number[]; serieB: number[]; labels: string[] }) {
  const max = Math.max(...serieA, ...serieB, 1) * 1.1;
  const a = path(serieA, max), b = path(serieB, max);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Compras y pagos de los últimos 12 meses">
      {[0, 1, 2, 3].map((g) => {
        const y = P.t + (g * (H - P.t - P.b)) / 3;
        return <line key={g} x1={P.l} x2={W - P.r} y1={y} y2={y} stroke="rgba(28,28,28,.08)" />;
      })}
      {labels.map((m, i) => (
        <text key={m} x={P.l + (i * (W - P.l - P.r)) / Math.max(labels.length - 1, 1)} y={H - 6} textAnchor="middle" fontSize="11" fill="rgba(28,28,28,.4)">{m}</text>
      ))}
      <motion.path d={b.d} fill="none" stroke="#a8c5da" strokeWidth={2} strokeLinecap="round"
        initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.8, delay: 0.5 }} />
      <motion.path d={a.d} fill="none" stroke="#1c1c1c" strokeWidth={2} strokeLinecap="round"
        initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 2, delay: 0.3 }} />
      <circle cx={a.last[0]} cy={a.last[1]} r={5} fill="#1c1c1c" stroke="#f5f5f5" strokeWidth={2.5} />
      <motion.circle cx={a.last[0]} cy={a.last[1]} r={5} fill="none" stroke="#1c1c1c"
        animate={{ r: [5, 16], opacity: [0.8, 0] }} transition={{ duration: 2, repeat: Infinity }} />
    </svg>
  );
}
