"use client";
import { motion, useReducedMotion } from "motion/react";

// Marca: una "C" armada con dos trazos (violeta y tinta) y un punto verde de cierre.
// Los trazos nacen torcidos y giran hasta alinearse: la idea de "ordenar tus números".
const C = 32, R = 22, SW = 9, LARGO = 146;
const VIOLETA = "#95a4fc", TINTA = "#1c1c1c", VERDE = "#a1e3cb";

export function LogoMark({ size = 24, animado = false, className }: { size?: number; animado?: boolean; className?: string }) {
  const quieto = useReducedMotion() || !animado;
  const trazo = (color: string, angulo: number, desde: number, retraso: number) => (
    <motion.g key={color} style={{ transformOrigin: `${C}px ${C}px` }}
      initial={quieto ? false : { rotate: desde, opacity: 0 }} animate={{ rotate: angulo, opacity: 1 }}
      transition={{ duration: 1.5, delay: retraso, ease: [0.16, 1, 0.3, 1] }}>
      <motion.circle cx={C} cy={C} r={R} fill="none" stroke={color} strokeWidth={SW} strokeLinecap="round" pathLength={360}
        initial={quieto ? false : { strokeDasharray: "0 360" }} animate={{ strokeDasharray: `${LARGO} ${360 - LARGO}` }}
        transition={{ duration: 1.3, delay: retraso, ease: [0.16, 1, 0.3, 1] }} />
    </motion.g>
  );
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} role="img" aria-label="Contaduría" className={className}>
      {trazo(VIOLETA, 30, -230, 0)}
      {trazo(TINTA, 184, 330, 0.12)}
      <motion.circle cx={53} cy={C} r={4.2} fill={VERDE} style={{ transformOrigin: "53px 32px" }}
        initial={quieto ? false : { scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 420, damping: 14, delay: quieto ? 0 : 1.35 }} />
    </svg>
  );
}
