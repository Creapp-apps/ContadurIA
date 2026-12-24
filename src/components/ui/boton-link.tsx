import { ArrowRight, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

const VARIANTES = {
  // Naranja suave que se llena al pasar el mouse.
  suave: "bg-[#c2410c]/10 text-[#c2410c] hover:bg-[#c2410c] hover:text-white hover:shadow-[0_8px_18px_rgba(194,65,12,.3)]",
  primario: "bg-ink text-white hover:shadow-[0_8px_18px_rgba(28,25,23,.25)]",
  contorno: "border border-line bg-white text-ink hover:border-[#c2410c]/40 hover:bg-[#c2410c]/[.06] hover:text-[#c2410c]",
} as const;

/** Enlace con forma de botón: nunca texto subrayado. Para navegar entre pantallas. */
export function BotonLink({ href, children, icono: Icono, flecha = false, variante = "suave", className }:
  { href: string; children: React.ReactNode; icono?: LucideIcon; flecha?: boolean; variante?: keyof typeof VARIANTES; className?: string }) {
  return (
    <Link href={href} className={cn("group inline-flex h-9 items-center justify-center gap-2 rounded-lg px-3.5 font-medium outline-none transition-[background-color,color,transform,box-shadow,border-color] duration-200 hover:-translate-y-px focus-visible:ring-2 focus-visible:ring-[#c2410c]/40 active:translate-y-0 active:scale-[.97]", VARIANTES[variante], className)}>
      {Icono && <Icono className="size-4 transition-transform duration-200 group-hover:rotate-90" strokeWidth={2.2} />}
      {children}
      {flecha && <ArrowRight className="size-4 transition-transform duration-200 group-hover:translate-x-1" strokeWidth={2.2} />}
    </Link>
  );
}
