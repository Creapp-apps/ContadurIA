"use client";
import { AnimatePresence, motion } from "motion/react";
import {
  Boxes, Calculator, ClipboardList, LayoutDashboard, PanelLeftClose, PanelLeftOpen,
  LogOut, Percent, ScrollText, Settings, Truck, Wallet, type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useSyncExternalStore } from "react";
import { salir } from "@/app/login/actions";
import { cn } from "@/lib/utils";

type Item = { label: string; href: string; icon: LucideIcon; badge?: string };
const grupos: { titulo: string; items: Item[] }[] = [
  { titulo: "Paneles", items: [
    { label: "Resumen", href: "/", icon: LayoutDashboard },
    { label: "Proveedores", href: "/proveedores", icon: Truck },
    { label: "Pedidos de compra", href: "/pedidos", icon: ClipboardList },
    { label: "Stock y reposición", href: "/stock", icon: Boxes },
    { label: "Costo de producción", href: "/costos", icon: Calculator },
    { label: "Impuestos", href: "/impuestos", icon: Percent },
    { label: "Pagos y cheques", href: "/pagos", icon: Wallet },
  ] },
  { titulo: "Sistema", items: [
    { label: "Auditoría", href: "/auditoria", icon: ScrollText },
    { label: "Configuración", href: "/configuracion", icon: Settings },
  ] },
];

const MotionLink = motion.create(Link);
const KEY = "sidebar-colapsado";
const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb); }; };
const leer = () => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } };
const escribir = (v: boolean) => { try { localStorage.setItem(KEY, v ? "1" : "0"); } catch {} listeners.forEach((l) => l()); };

export function Sidebar({ empresa, email }: { empresa: string; email: string }) {
  const pathname = usePathname();
  const colapsado = useSyncExternalStore(subscribe, leer, () => false);
  const alternar = useCallback(() => escribir(!leer()), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") { e.preventDefault(); alternar(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [alternar]);

  const Toggle = colapsado ? PanelLeftOpen : PanelLeftClose;

  return (
    <motion.aside
      initial={false}
      animate={{ width: colapsado ? 68 : 232 }}
      transition={{ type: "spring", stiffness: 380, damping: 36 }}
      className="relative flex shrink-0 flex-col gap-1 border-r border-line p-3"
      aria-label="Navegación principal"
    >
      <div className={cn("flex h-10 items-center pb-1", colapsado ? "justify-center" : "justify-between pl-1")}>
        {!colapsado && (
          <div className="flex items-center gap-2 font-semibold">
            <span className="grid size-6 place-items-center rounded-full bg-ink text-xs text-white">C</span>
            Contaduría
          </div>
        )}
        <button
          type="button"
          onClick={alternar}
          aria-label={colapsado ? "Expandir menú" : "Colapsar menú"}
          aria-expanded={!colapsado}
          title="Ctrl/⌘ + B"
          className="grid size-8 place-items-center rounded-lg text-ink-60 outline-none transition-colors hover:bg-wash hover:text-ink focus-visible:ring-2 focus-visible:ring-ink/30"
        >
          <Toggle className="size-4" />
        </button>
      </div>

      {grupos.map((g, gi) => (
        <nav key={g.titulo} className="flex flex-col gap-1">
          {colapsado ? (
            gi > 0 && <div className="mx-2 my-2 h-px bg-line" />
          ) : (
            <div className="px-2 pb-1 pt-3 text-ink-40">{g.titulo}</div>
          )}
          {g.items.map((it) => {
            const on = it.href === "/" ? pathname === "/" : pathname.startsWith(it.href);
            return (
            <MotionLink
              key={it.label}
              href={it.href}
              aria-label={it.label}
              aria-current={on ? "page" : undefined}
              whileHover={{ x: colapsado ? 0 : 2 }}
              className={cn(
                "group relative flex h-9 items-center rounded-lg text-ink outline-none transition-colors hover:bg-wash focus-visible:ring-2 focus-visible:ring-ink/30",
                colapsado ? "justify-center" : "gap-3 px-2",
                on && "bg-wash font-medium",
              )}
            >
              {on && (
                <motion.span layoutId="nav-activo" className="absolute -left-3 top-2 h-5 w-1 rounded-r bg-ink" />
              )}
              <it.icon className={cn("size-4 flex-none", on ? "text-ink" : "text-ink-60 group-hover:text-ink")} strokeWidth={1.75} />
              <AnimatePresence initial={false}>
                {!colapsado && (
                  <motion.span
                    initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}
                    className="flex-1 whitespace-nowrap"
                  >
                    {it.label}
                  </motion.span>
                )}
              </AnimatePresence>
              {it.badge && !colapsado && <span className="text-xs text-ink-40">{it.badge}</span>}
              {it.badge && colapsado && <span className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-ink" />}
              {colapsado && (
                <span
                  role="tooltip"
                  className="pointer-events-none absolute left-full z-20 ml-3 whitespace-nowrap rounded-md bg-ink px-2 py-1 text-xs text-white opacity-0 shadow-sm transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                >
                  {it.label}{it.badge ? ` · ${it.badge}` : ""}
                </span>
              )}
            </MotionLink>
            );
          })}
        </nav>
      ))}
      <div className="mt-auto flex flex-col gap-1 border-t border-line pt-3">
        {!colapsado && (
          <div className="min-w-0 px-2 pb-1">
            <div className="truncate font-medium">{empresa}</div>
            <div className="truncate text-xs text-ink-40">{email}</div>
          </div>
        )}
        <form action={salir}>
          <button type="submit" aria-label="Cerrar sesión" title="Cerrar sesión"
            className={cn("flex h-9 w-full items-center rounded-lg text-ink-60 outline-none transition-colors hover:bg-wash hover:text-ink focus-visible:ring-2 focus-visible:ring-ink/30", colapsado ? "justify-center" : "gap-3 px-2")}>
            <LogOut className="size-4" strokeWidth={1.75} />
            {!colapsado && "Cerrar sesión"}
          </button>
        </form>
      </div>
    </motion.aside>
  );
}
