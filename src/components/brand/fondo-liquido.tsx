"use client";
import { useEffect, useRef } from "react";

type Rect = { top: number; left: number; width: number; height: number };
const M = 132;              // puntos del borde
const DURACION = 1.5;       // s, total
const MARGEN = 160;         // el borde final queda fuera de la pantalla: el rebote nunca descubre el fondo

// Rayo desde el centro hasta el borde de un rectángulo.
function borde(cx: number, cy: number, hw: number, hh: number, a: number) {
  const c = Math.cos(a), s = Math.sin(a);
  const t = Math.min(hw / Math.max(Math.abs(c), 1e-6), hh / Math.max(Math.abs(s), 1e-6));
  return [cx + c * t, cy + s * t, c, s] as const;
}

// Resorte amortiguado: sale rápido, pasa de largo un poco y se asienta.
const resorte = (u: number) => (u <= 0 ? 0 : u >= 1.6 ? 1 : 1 - Math.exp(-6 * u) * Math.cos(10.5 * u));

function trazado(r: Rect, W: number, H: number, t: number) {
  const cx0 = r.left + r.width / 2, cy0 = r.top + r.height / 2, hw0 = r.width / 2, hh0 = r.height / 2;
  const cx1 = W / 2, cy1 = H / 2, hw1 = W / 2 + MARGEN, hh1 = H / 2 + MARGEN;
  const prog = Math.min(1, t / DURACION);
  const onda = Math.sin(Math.PI * Math.min(1, t / (DURACION * 0.8))) ** 1.4;   // la ondulación se calma al llegar
  const pts: [number, number][] = [];
  for (let i = 0; i < M; i++) {
    const a = (i / M) * Math.PI * 2;
    const [x0, y0] = borde(cx0, cy0, hw0, hh0, a), [x1, y1, nx, ny] = borde(cx1, cy1, hw1, hh1, a);
    // Cada punto sale con un retardo distinto: el frente avanza ondulado, como un líquido.
    const retardo = 0.3 * (0.5 + 0.5 * Math.sin(a * 3 + 0.9)) + 0.06 * (0.5 + 0.5 * Math.sin(a * 7));
    const e = resorte((t - retardo) / 0.85);
    const rizo = 26 * onda * (Math.sin(a * 5 + t * 8) * 0.6 + Math.sin(a * 9 - t * 6) * 0.4);
    pts.push([x0 + (x1 - x0) * e + nx * rizo * (1 - prog * 0.3), y0 + (y1 - y0) * e + ny * rizo * (1 - prog * 0.3)]);
  }
  const f = (n: number) => n.toFixed(1);
  const medio = (p: [number, number], q: [number, number]) => `${f((p[0] + q[0]) / 2)},${f((p[1] + q[1]) / 2)}`;
  let d = `M${medio(pts[M - 1], pts[0])}`;
  for (let i = 0; i < M; i++) d += ` Q${f(pts[i][0])},${f(pts[i][1])} ${medio(pts[i], pts[(i + 1) % M])}`;
  return `path("${d} Z")`;
}

/** Fondo que nace del rectángulo de la tarjeta y se expande hasta llenar la pantalla con el borde ondulando como un líquido. */
export function FondoLiquido({ rect, className }: { rect: Rect; className: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!, W = window.innerWidth, H = window.innerHeight;
    let raf = 0;
    const t0 = performance.now();
    const paso = (now: number) => {
      const t = (now - t0) / 1000;
      if (t >= DURACION) { el.style.clipPath = "none"; return; }
      el.style.clipPath = trazado(rect, W, H, t);
      raf = requestAnimationFrame(paso);
    };
    raf = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(raf);
  }, [rect]);
  const W = typeof window === "undefined" ? 1280 : window.innerWidth, H = typeof window === "undefined" ? 720 : window.innerHeight;
  return <div ref={ref} aria-hidden className={`absolute inset-0 will-change-[clip-path] ${className}`} style={{ clipPath: trazado(rect, W, H, 0) }} />;
}
