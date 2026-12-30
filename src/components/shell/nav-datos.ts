import { BookOpen, Boxes, PackagePlus, Calculator, ChartColumn, ClipboardCheck, ClipboardList, FileCheck2, FileWarning, LayoutDashboard, Percent, ScrollText, ShoppingBag, Settings, SquareKanban, Truck, Wallet, type LucideIcon } from "lucide-react";

export type ItemNav = { label: string; href: string; icon: LucideIcon };
export const GRUPOS: { titulo: string; items: ItemNav[] }[] = [
  { titulo: "General", items: [
    { label: "Resumen", href: "/", icon: LayoutDashboard },
  ] },
  { titulo: "Compras", items: [
    { label: "Proveedores", href: "/proveedores", icon: Truck },
    { label: "Pedidos de compra", href: "/pedidos", icon: ClipboardList },
    { label: "Pipeline", href: "/pipeline", icon: SquareKanban },
    { label: "Control de calidad", href: "/control", icon: ClipboardCheck },
    { label: "Reclamos", href: "/reclamos", icon: FileWarning },
    { label: "Facturas pendientes", href: "/facturas", icon: FileCheck2 },
    { label: "Informes", href: "/informes", icon: ChartColumn },
  ] },
  { titulo: "Producción", items: [
    { label: "Stock", href: "/stock", icon: Boxes },
    { label: "Reposición", href: "/reposicion", icon: PackagePlus },
    { label: "Costo de producción", href: "/costos", icon: Calculator },
    { label: "Ventas", href: "/ventas", icon: ShoppingBag },
  ] },
  { titulo: "Finanzas", items: [
    { label: "Impuestos", href: "/impuestos", icon: Percent },
    { label: "Cuentas corrientes", href: "/cuentas", icon: BookOpen },
    { label: "Pagos y cheques", href: "/pagos", icon: Wallet },
  ] },
  { titulo: "Sistema", items: [
    { label: "Auditoría", href: "/auditoria", icon: ScrollText },
    { label: "Configuración", href: "/configuracion", icon: Settings },
  ] },
];

export const esActivo = (href: string, pathname: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
export const seccionDe = (pathname: string) => GRUPOS.flatMap((g) => g.items).find((i) => esActivo(i.href, pathname))?.label ?? "la sección";
