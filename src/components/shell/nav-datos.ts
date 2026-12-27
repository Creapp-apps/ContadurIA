import { Boxes, Calculator, ClipboardList, LayoutDashboard, Percent, ScrollText, Settings, Truck, Wallet, type LucideIcon } from "lucide-react";

export type ItemNav = { label: string; href: string; icon: LucideIcon };
export const GRUPOS: { titulo: string; items: ItemNav[] }[] = [
  { titulo: "General", items: [
    { label: "Resumen", href: "/", icon: LayoutDashboard },
  ] },
  { titulo: "Compras", items: [
    { label: "Proveedores", href: "/proveedores", icon: Truck },
    { label: "Pedidos de compra", href: "/pedidos", icon: ClipboardList },
  ] },
  { titulo: "Producción", items: [
    { label: "Stock y reposición", href: "/stock", icon: Boxes },
    { label: "Costo de producción", href: "/costos", icon: Calculator },
  ] },
  { titulo: "Finanzas", items: [
    { label: "Impuestos", href: "/impuestos", icon: Percent },
    { label: "Pagos y cheques", href: "/pagos", icon: Wallet },
  ] },
  { titulo: "Sistema", items: [
    { label: "Auditoría", href: "/auditoria", icon: ScrollText },
    { label: "Configuración", href: "/configuracion", icon: Settings },
  ] },
];

export const esActivo = (href: string, pathname: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
export const seccionDe = (pathname: string) => GRUPOS.flatMap((g) => g.items).find((i) => esActivo(i.href, pathname))?.label ?? "la sección";
