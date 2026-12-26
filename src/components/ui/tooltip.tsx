"use client";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";

/** Tooltip inmediato al pasar el mouse o enfocar. Se dibuja en un portal con posición fija: ningún contenedor con scroll lo recorta. */
export function Tooltip({ texto, children, className }: { texto: string; children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const mostrar = () => {
    const r = ref.current?.getBoundingClientRect();
    if (!r) return;
    // Se mantiene dentro de la ventana: ~8px de margen a cada lado (el ancho real se corrige al medirlo).
    setPos({ x: r.left + r.width / 2, y: r.top });
  };
  return (
    <span ref={ref} className={className ?? "inline-flex"} onMouseEnter={mostrar} onMouseLeave={() => setPos(null)} onFocus={mostrar} onBlur={() => setPos(null)}>
      {children}
      {pos && typeof document !== "undefined" && createPortal(
        <Burbuja texto={texto} x={pos.x} y={pos.y} />, document.body)}
    </span>
  );
}

function Burbuja({ texto, x, y }: { texto: string; x: number; y: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [dx, setDx] = useState(0);
  return (
    <span role="tooltip" ref={(el) => {
      ref.current = el;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const corr = Math.min(0, window.innerWidth - 8 - (r.right - dx)) + Math.max(0, 8 - (r.left - dx));
      if (corr !== dx) setDx(corr);
    }}
      style={{ left: x + dx, top: y - 8 }}
      className="pointer-events-none fixed z-[300] -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg bg-ink px-2.5 py-1.5 text-xs text-white shadow-lg">{texto}</span>
  );
}
