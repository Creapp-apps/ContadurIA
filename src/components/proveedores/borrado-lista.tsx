"use client";
import { motion } from "motion/react";
import { Trash2 } from "lucide-react";
import { useEffect, useRef } from "react";

const ALTO = 56; // de cada renglón
const FINAL = 168; // del recuadro, ya comprimido
const DURACION_MS = 2000;

/** Despedida de la lista ya borrada: los renglones se comprimen contra el centro y caen al tacho. */
export function BorradoLista({ filas, total, titulo = "Lista eliminada", onFin }: { titulo?: string; filas: { id: string; producto: string; precio: string }[]; total: number; onFin: () => void }) {
  const fin = useRef(onFin);
  useEffect(() => { fin.current = onFin; });
  useEffect(() => { const t = setTimeout(() => fin.current(), DURACION_MS); return () => clearTimeout(t); }, []);

  return (
    <motion.div role="status" initial={{ height: filas.length * ALTO }} animate={{ height: FINAL }} transition={{ delay: 0.45, duration: 0.5, ease: [0.65, 0, 0.35, 1] }}
      className="relative overflow-hidden rounded-2xl bg-wash">
      {filas.map((f, i) => (
        <motion.div key={f.id} aria-hidden style={{ top: i * ALTO, height: ALTO - 4 }}
          initial={{ y: 0, scaleX: 1, scaleY: 1, opacity: 1 }}
          animate={{ y: [0, 0, FINAL / 2 - (i * ALTO + ALTO / 2)], scaleX: [1, 0.96, 0.12], scaleY: [1, 0.82, 0.08], opacity: [1, 1, 0] }}
          transition={{ delay: i * 0.035, duration: 0.85, times: [0, 0.25, 1], ease: "easeInOut" }}
          className="absolute inset-x-1 flex items-center justify-between gap-3 rounded-xl bg-white px-4 text-sm shadow-sm">
          <b className="truncate font-medium">{f.producto}</b><span className="tabular-nums">{f.precio}</span>
        </motion.div>
      ))}
      <div className="absolute inset-x-0 top-0 grid place-items-center text-center" style={{ height: FINAL }}>
        <div>
          <motion.span initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.75, type: "spring", stiffness: 420, damping: 16 }}
            className="mx-auto mb-2 grid size-14 place-items-center rounded-full bg-[#c0392b]/10 text-[#c0392b]">
            <motion.span animate={{ rotate: [0, -16, 13, -8, 4, 0] }} transition={{ delay: 1.05, duration: 0.55 }}><Trash2 className="size-6" /></motion.span>
          </motion.span>
          <motion.p initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.1 }} className="font-semibold">
            {titulo} · {total} {total === 1 ? "producto" : "productos"}
          </motion.p>
        </div>
      </div>
    </motion.div>
  );
}
