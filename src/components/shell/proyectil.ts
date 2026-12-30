"use client";
import { useSyncExternalStore } from "react";
import { animStore } from "./nav-store";

// Contadores de novedades sin mirar en el menú, guardados en este navegador.
export type Seccion = "/pipeline" | "/stock" | "/control" | "/reclamos" | "/cuentas";
const clave = (s: string) => `${s.slice(1)}-nuevos`;
const oyentes = new Set<() => void>();
const leer = (s: string) => { try { return Number(localStorage.getItem(clave(s))) || 0; } catch { return 0; } };
const fijar = (s: string, n: number) => { try { localStorage.setItem(clave(s), String(n)); } catch {} oyentes.forEach((f) => f()); };
const suscribir = (f: () => void) => { oyentes.add(f); return () => void oyentes.delete(f); };
export const useNovedades = (seccion: string) => useSyncExternalStore(suscribir, () => leer(seccion), () => 0);
export const visto = (seccion: string) => { if (leer(seccion)) fijar(seccion, 0); };

/** Posición y texto de algo que puede desaparecer antes de que arranque la animación. */
export type Foto = { caja: DOMRect; texto: string };
export const foto = (el: Element, texto: string): Foto => ({ caja: el.getBoundingClientRect(), texto });

const NARANJA = "#c2410c";
function ficha(estilo: Partial<CSSStyleDeclaration>, texto = "") {
  const el = document.createElement("div");
  el.setAttribute("aria-hidden", "true");
  el.textContent = texto;
  Object.assign(el.style, { position: "fixed", left: "0", top: "0", zIndex: "500", pointerEvents: "none", boxSizing: "border-box", display: "grid", placeItems: "center", overflow: "hidden", whiteSpace: "nowrap" }, estilo);
  document.body.appendChild(el);
  return el;
}
const fin = (a: Animation) => a.finished.catch(() => undefined);

/**
 * Los elementos se comprimen en una bola, que sale disparada en arco hasta la sección del menú.
 * Al impactar suma 1 al contador. Si el usuario pidió menos movimiento, solo suma.
 */
export async function lanzar(seccion: Seccion, renglones: (HTMLElement | Foto)[]) {
  const destino = document.querySelector<HTMLElement>(`[data-nav="${seccion}"]`);
  if (!destino || !renglones.length || animStore.leer() === "sin" || matchMedia("(prefers-reduced-motion: reduce)").matches) { fijar(seccion, leer(seccion) + 1); return; }

  const cajas = renglones.map((r) => (r instanceof HTMLElement ? r.getBoundingClientRect() : r.caja));
  const cx = cajas.reduce((s, c) => s + c.left + c.width / 2, 0) / cajas.length;
  const cy = cajas.reduce((s, c) => s + c.top + c.height / 2, 0) / cajas.length;

  // 1) Compresión: cada renglón se estira apenas y se cierra sobre el centro.
  renglones.forEach((r) => r instanceof HTMLElement && r.animate([{ opacity: 1 }, { opacity: 0.15 }], { duration: 250, fill: "forwards" }));
  await Promise.all(cajas.map(async (c, i) => {
    const el = ficha({ width: `${c.width}px`, height: `${c.height}px`, borderRadius: "12px", background: "#fff", border: `2px solid ${NARANJA}`, boxShadow: "0 12px 30px rgba(194,65,12,.25)", font: "600 14px var(--font-inter), sans-serif", color: "#1c1917" },
      (() => { const r = renglones[i]; return r instanceof HTMLElement ? r.dataset.itemPedido ?? "" : r.texto; })());
    const x = c.left, y = c.top;
    await fin(el.animate([
      { transform: `translate(${x}px, ${y}px) scale(1)`, opacity: 1 },
      { transform: `translate(${x}px, ${y}px) scale(1.03, 1.12)`, opacity: 1, offset: 0.2 },
      { transform: `translate(${cx - c.width / 2}px, ${cy - c.height / 2}px) scale(${44 / c.width}, ${44 / c.height})`, opacity: 0.7 },
    ], { duration: 520, delay: i * 55, easing: "cubic-bezier(.6,-0.1,.3,1)", fill: "both" }));
    el.remove();
  }));

  // 2) Proyectil: se carga (aplastado) y vuela en parábola con estela.
  const T = 46;
  const bola = ficha({ width: `${T}px`, height: `${T}px`, borderRadius: "999px", background: `radial-gradient(circle at 32% 30%, #fed7aa, #fb923c 45%, ${NARANJA})`, boxShadow: "0 0 24px 6px rgba(251,146,60,.55)", fontSize: "20px" }, "📦");
  const en = (x: number, y: number, extra: string) => `translate(${x - T / 2}px, ${y - T / 2}px) ${extra}`;
  await fin(bola.animate([{ transform: en(cx, cy, "scale(.4)") }, { transform: en(cx, cy, "scale(1.35, .75)"), offset: 0.6 }, { transform: en(cx, cy, "scale(1)") }], { duration: 260, easing: "ease-out", fill: "forwards" }));

  const d = destino.getBoundingClientRect();
  const tx = d.left + d.width / 2, ty = d.top + d.height / 2;
  const mx = (cx + tx) / 2, my = Math.max(20, Math.min(cy, ty) - 220); // punto de control: el arco pasa por arriba
  const punto = (t: number) => ({ x: (1 - t) ** 2 * cx + 2 * (1 - t) * t * mx + t * t * tx, y: (1 - t) ** 2 * cy + 2 * (1 - t) * t * my + t * t * ty });
  const vuelo = Array.from({ length: 31 }, (_, i) => {
    const t = i / 30, p = punto(t), q = punto(Math.min(1, t + 0.02)), o = punto(Math.max(0, t - 0.02));
    const giro = (Math.atan2(q.y - o.y, q.x - o.x) * 180) / Math.PI;
    const estira = 1 + Math.sin(t * Math.PI) * 0.35;
    return { transform: en(p.x, p.y, `rotate(${giro}deg) scale(${estira * (1 - t * 0.35)}, ${(2 - estira) * (1 - t * 0.35)})`) };
  });
  const opciones = { duration: 760, easing: "cubic-bezier(.45,.05,.55,.95)", fill: "forwards" } as const;
  const estela = Array.from({ length: 6 }, (_, i) => {
    const s = T * (0.62 - i * 0.07);
    const el = ficha({ width: `${s}px`, height: `${s}px`, borderRadius: "999px", background: "#fb923c", opacity: "0" });
    const a = el.animate(vuelo.map((_, k) => { const p = punto(k / 30); return { transform: `translate(${p.x - s / 2}px, ${p.y - s / 2}px)`, opacity: k === 0 || k === 30 ? 0 : 0.5 - i * 0.07 }; }), { ...opciones, delay: (i + 1) * 28 });
    return fin(a).then(() => el.remove());
  });
  await fin(bola.animate(vuelo, opciones));
  bola.remove();

  // 3) Impacto: aparece el contador, onda expansiva, chispas y sacudida del ítem del menú.
  fijar(seccion, leer(seccion) + 1);
  const onda = ficha({ width: "40px", height: "40px", borderRadius: "999px", border: `3px solid ${NARANJA}` });
  void fin(onda.animate([{ transform: `translate(${tx - 20}px, ${ty - 20}px) scale(.3)`, opacity: 1 }, { transform: `translate(${tx - 20}px, ${ty - 20}px) scale(3.2)`, opacity: 0 }], { duration: 520, easing: "ease-out" })).then(() => onda.remove());
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const chispa = ficha({ width: "7px", height: "7px", borderRadius: "999px", background: i % 2 ? "#fb923c" : NARANJA });
    void fin(chispa.animate([{ transform: `translate(${tx}px, ${ty}px) scale(1)`, opacity: 1 }, { transform: `translate(${tx + Math.cos(a) * 52}px, ${ty + Math.sin(a) * 52}px) scale(0)`, opacity: 0 }], { duration: 480, easing: "cubic-bezier(.16,1,.3,1)" })).then(() => chispa.remove());
  }
  destino.animate([{ transform: "scale(1)" }, { transform: "scale(.86)" }, { transform: "scale(1.08)" }, { transform: "scale(.97)" }, { transform: "scale(1)" }], { duration: 480, easing: "ease-out" });
  await Promise.all(estela);
  await new Promise((r) => setTimeout(r, 420));
}
