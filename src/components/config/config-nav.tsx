"use client";
import { motion } from "motion/react";
import { Bot, Building2, Palette, Truck, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const SECCIONES: { href: string; label: string; detalle: string; icon: LucideIcon }[] = [
  { href: "/configuracion/empresa", label: "Empresa", detalle: "Datos fiscales y de contacto", icon: Building2 },
  { href: "/configuracion/equipo", label: "Equipo", detalle: "Personas y permisos", icon: Users },
  { href: "/configuracion/proveedores", label: "Proveedores", detalle: "Campos del formulario", icon: Truck },
  { href: "/configuracion/mcp", label: "Agentes IA", detalle: "Conectar con MCP", icon: Bot },
  { href: "/configuracion/apariencia", label: "Apariencia", detalle: "Menú y animaciones", icon: Palette },
];

export function ConfigNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Secciones de configuración" className="flex shrink-0 gap-1 overflow-x-auto md:w-[236px] md:flex-col md:overflow-visible">
      {SECCIONES.map((s) => {
        const activo = pathname.startsWith(s.href);
        return (
          <Link key={s.href} href={s.href} aria-current={activo ? "page" : undefined}
            className={cn("relative flex items-center gap-3 rounded-xl px-3 py-2.5 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ink/30", activo ? "text-ink" : "text-ink-60 hover:bg-black/[.03]")}>
            {activo && <motion.span layoutId="config-activo" transition={{ type: "spring", stiffness: 300, damping: 32 }} className="absolute inset-0 rounded-xl bg-wash shadow-[0_0_0_1px_rgba(0,0,0,.04)]" />}
            <span className={cn("relative grid size-9 flex-none place-items-center rounded-lg transition-colors", activo ? "bg-ink text-white" : "bg-wash")}><s.icon className="size-[18px]" strokeWidth={1.75} /></span>
            <span className="relative min-w-0">
              <span className="block whitespace-nowrap font-medium">{s.label}</span>
              <span className="hidden truncate text-xs text-ink-40 md:block">{s.detalle}</span>
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
