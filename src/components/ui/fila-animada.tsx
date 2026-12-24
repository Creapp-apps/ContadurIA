"use client";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";

/**
 * Envoltorio para filas que se agregan o se quitan de una lista. Entra deslizándose con rebote y al quitarla
 * sale hacia la derecha mientras las de abajo suben. Usar dentro de <AnimatePresence initial={false}>.
 */
export function FilaAnimada({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <motion.div layout="position" className={cn("-mx-1 overflow-hidden px-1", className)}
      initial={{ opacity: 0, x: -42, height: 0, scale: 0.95 }}
      animate={{ opacity: 1, x: 0, height: "auto", scale: 1, transition: { x: { type: "spring", stiffness: 420, damping: 20 }, scale: { type: "spring", stiffness: 420, damping: 20 }, opacity: { duration: 0.2 }, height: { duration: 0.3, ease: [0.16, 1, 0.3, 1] } } }}
      exit={{ opacity: 0, x: 110, height: 0, scale: 0.94, transition: { opacity: { duration: 0.22 }, x: { duration: 0.3, ease: [0.4, 0, 0.9, 0.5] }, scale: { duration: 0.3 }, height: { delay: 0.14, duration: 0.24, ease: [0.4, 0, 0.2, 1] } } }}>
      {children}
    </motion.div>
  );
}
