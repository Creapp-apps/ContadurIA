"use client";
import { motion } from "motion/react";
import { LogoMark } from "@/components/brand/logo";

// Dos nodos unidos por una línea con pulsos que viajan: es la imagen de "agente ↔ ContadurIA".
export function Conector({ izquierda, activo = true, compacto = false }: { izquierda: React.ReactNode; activo?: boolean; compacto?: boolean }) {
  const lado = compacto ? "size-16 rounded-2xl" : "size-20 rounded-3xl";
  return (
    <div className="flex items-center justify-center gap-3 sm:gap-4" aria-hidden>
      <motion.div initial={{ x: -24, opacity: 0, scale: 0.9 }} animate={{ x: 0, opacity: 1, scale: 1 }} transition={{ type: "spring", stiffness: 260, damping: 22 }}
        className={`grid place-items-center border border-line bg-white shadow-[0_10px_30px_-18px_rgba(28,25,23,.5)] ${lado}`}>{izquierda}</motion.div>
      <div className="relative h-1.5 w-20 overflow-hidden rounded-full bg-line sm:w-28">
        <motion.span initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} style={{ transformOrigin: "left" }} transition={{ duration: 0.8, delay: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="absolute inset-0 rounded-full bg-gradient-to-r from-[#c2410c] to-[#fb923c]" />
        {activo && [0, 0.6, 1.2].map((d) => (
          <motion.span key={d} className="absolute top-0 h-full w-5 rounded-full bg-white/80 blur-[2px]"
            initial={{ left: "-20%" }} animate={{ left: "110%" }} transition={{ duration: 1.8, delay: 1 + d, repeat: Infinity, ease: "easeInOut" }} />
        ))}
      </div>
      <motion.div initial={{ x: 24, opacity: 0, scale: 0.9 }} animate={{ x: 0, opacity: 1, scale: 1 }} transition={{ type: "spring", stiffness: 260, damping: 22, delay: 0.08 }}
        className={`grid place-items-center bg-ink shadow-[0_14px_34px_-14px_rgba(194,65,12,.55)] ${lado}`}>
        <LogoMark size={compacto ? 36 : 44} dark />
      </motion.div>
    </div>
  );
}

// Marca de cada asistente (iniciales sobre su color): sin logos oficiales, no hay archivo para usarlos.
export function MarcaAgente({ nombre, className = "size-9" }: { nombre: string; className?: string }) {
  if (/^claude/i.test(nombre)) {
    const rayos = [[0, 10], [30, 7], [58, 9.5], [90, 7.5], [120, 10], [148, 7], [180, 9.5], [210, 7.5], [238, 10], [268, 7], [298, 9.5], [328, 7.5]];
    return (
      <svg viewBox="0 0 48 48" className={className}>
        {rayos.map(([g, l]) => <rect key={g} x="22" y={20 - l} width="4" height={l + 2} rx="2" fill="#D97757" transform={`rotate(${g} 24 24)`} />)}
        <circle cx="24" cy="24" r="5" fill="#D97757" />
      </svg>
    );
  }
  return <span className="text-2xl font-semibold text-ink">{nombre.slice(0, 1).toUpperCase()}</span>;
}
