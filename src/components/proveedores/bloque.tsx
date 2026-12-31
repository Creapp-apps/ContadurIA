"use client";
import { motion, useAnimate, useReducedMotion, type AnimationSequence } from "motion/react";
import { BadgeDollarSign, Building2, FileText, LayoutList, MapPin, Phone, ShoppingCart, Truck, Wallet, type LucideIcon } from "lucide-react";
import { useRef } from "react";
import { cn } from "@/lib/utils";

/** Cómo se mueve el ícono al pasar el mouse. «viaje» recorre el riel libre del título. */
type Gesto = "viaje" | "hoja" | "giro" | "salto" | "sello" | "llamada";

const TEMAS = {
  facturacion: { Icono: FileText, gesto: "hoja", fondo: "bg-[#eef4ff] border-[#d5e3fd]", barra: "bg-[#dfeaff]", tinta: "text-[#1d4ed8]" },
  pago: { Icono: Wallet, gesto: "giro", fondo: "bg-[#f4f0ff] border-[#e2d9fd]", barra: "bg-[#e9e2ff]", tinta: "text-[#5b21b6]" },
  precios: { Icono: BadgeDollarSign, gesto: "sello", fondo: "bg-[#ecfaff] border-[#cbeefc]", barra: "bg-[#d8f3ff]", tinta: "text-[#0e6b8f]" },
  minimos: { Icono: ShoppingCart, gesto: "viaje", fondo: "bg-[#effaf1] border-[#cfeed5]", barra: "bg-[#dcf3e1]", tinta: "text-[#166534]" },
  envio: { Icono: Truck, gesto: "viaje", fondo: "bg-[#fff8e8] border-[#fbe8ba]", barra: "bg-[#ffefc7]", tinta: "text-[#92580a]" },
  identidad: { Icono: Building2, gesto: "salto", fondo: "bg-[#eef4ff] border-[#d5e3fd]", barra: "bg-[#dfeaff]", tinta: "text-[#1d4ed8]" },
  contacto: { Icono: Phone, gesto: "llamada", fondo: "bg-[#f4f0ff] border-[#e2d9fd]", barra: "bg-[#e9e2ff]", tinta: "text-[#5b21b6]" },
  ubicacion: { Icono: MapPin, gesto: "salto", fondo: "bg-[#effaf1] border-[#cfeed5]", barra: "bg-[#dcf3e1]", tinta: "text-[#166534]" },
  otros: { Icono: LayoutList, gesto: "salto", fondo: "bg-[#f6f6f5] border-[#e7e5e4]", barra: "bg-[#ecebe9]", tinta: "text-[#44403c]" },
} satisfies Record<string, { Icono: LucideIcon; gesto: Gesto; fondo: string; barra: string; tinta: string }>;
export type TemaBloque = keyof typeof TEMAS;

const GESTOS: Record<Exclude<Gesto, "viaje">, Record<string, number[]>> = {
  hoja: { rotate: [0, -12, 9, -5, 0], y: [0, -5, 0, -2, 0] },
  giro: { rotateY: [0, 180, 360], scale: [1, 1.3, 1] },
  salto: { y: [0, -11, 0, -4, 0], scaleY: [1, 1.1, 0.8, 1.04, 1] },
  sello: { scale: [1, 1.45, 0.85, 1.12, 1], rotate: [0, -18, 14, -6, 0] },
  llamada: { rotate: [0, -22, 20, -18, 16, -10, 0] },
};

export function Bloque({ tema, titulo, children, className }: { tema: TemaBloque; titulo: string; children: React.ReactNode; className?: string }) {
  const { Icono, gesto, fondo, barra, tinta } = TEMAS[tema];
  const [scope, animate] = useAnimate<HTMLElement>();
  const quieto = useReducedMotion();
  const riel = useRef<HTMLSpanElement>(null);
  const nombre = useRef<HTMLHeadingElement>(null);
  const andando = useRef(false);

  // El vehículo salta por encima del título, cae en el riel, lo recorre y vuelve. El título le hace lugar.
  async function viajar() {
    const libre = riel.current, h = nombre.current;
    if (!libre || !h || andando.current) return;
    andando.current = true;
    const caida = libre.offsetLeft - 12;
    const fin = Math.max(caida, libre.offsetLeft + libre.offsetWidth - 34);
    const ida: AnimationSequence = [
      ["[data-icono]", { x: [0, -5, 0], rotate: [0, -10, 0] }, { duration: 0.25 }],
      ["[data-icono]", { x: caida, y: [0, -24, 0] }, { duration: 0.45, ease: "easeInOut" }],
      ["[data-titulo]", { x: -30 }, { type: "spring", stiffness: 300, damping: 20, at: "<" }],
      ["[data-humo]", { opacity: [0, 0.8, 0], scale: [0.4, 1.6] }, { duration: 0.5 }],
      ["[data-icono]", { x: fin, rotate: [0, -8, 3, 0] }, { duration: 0.8, ease: [0.45, 0, 0.2, 1], at: "<" }],
      ["[data-icono]", { x: caida }, { duration: 0.65, ease: "easeInOut", at: "+0.2" }],
      ["[data-icono]", { x: 0, y: [0, -24, 0] }, { duration: 0.45, ease: "easeInOut" }],
      ["[data-titulo]", { x: 0 }, { type: "spring", stiffness: 300, damping: 18, at: "<" }],
    ];
    try { await animate(ida); } finally { andando.current = false; }
  }
  const mover = () => {
    if (quieto) return;
    if (gesto === "viaje") void viajar();
    else void animate("[data-icono]", GESTOS[gesto], { duration: 0.7, ease: "easeInOut" });
  };

  return (
    <motion.section ref={scope} initial={{ opacity: 0, y: 26, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: "spring", stiffness: 320, damping: 22 }}
      className={cn("rounded-2xl border", fondo, className)}>
      <header onPointerEnter={mover} onClick={mover} className={cn("relative flex h-11 cursor-default select-none items-center gap-2 rounded-t-[15px] px-3", barra, tinta)}>
        <span data-icono aria-hidden className="relative z-10 grid size-[22px] flex-none place-items-center">
          {gesto === "viaje" && <span data-humo className="absolute -left-2 bottom-0.5 size-2 rounded-full bg-current opacity-0" />}
          <Icono className="size-[22px]" strokeWidth={1.9} />
        </span>
        <h3 ref={nombre} data-titulo className="whitespace-nowrap font-semibold">{titulo}</h3>
        <span ref={riel} aria-hidden className={cn("h-px min-w-0 flex-1 self-end border-b border-dashed border-current", gesto === "viaje" ? "mb-2.5 opacity-30" : "opacity-0")} />
      </header>
      <div className="grid grid-cols-1 items-start gap-3 p-3 sm:grid-cols-2">{children}</div>
    </motion.section>
  );
}
