import { Suspense } from "react";
import { Splash } from "@/components/brand/splash";
import { Cargando } from "@/components/shell/cargando";
import { NavShell } from "@/components/shell/nav-shell";
import { getContext } from "@/lib/auth";

async function Shell({ children }: { children: React.ReactNode }) {
  const ctx = await getContext();
  // Compras recibidas sin factura = recibidas menos las que ya tienen una.
  const [recibidas, facturadas] = await Promise.all([
    ctx.supabase.from("pedidos_compra").select("id", { count: "exact", head: true }).eq("estado", "recibido"),
    ctx.supabase.from("factura_pedido").select("pedido_id", { count: "exact", head: true }),
  ]);
  const sinFactura = facturadas.error ? 0 : Math.max(0, (recibidas.count ?? 0) - (facturadas.count ?? 0));
  // Reclamos abiertos: el número queda en el menú hasta que se resuelvan.
  const { count } = await ctx.supabase.from("controles_calidad").select("id, pedidos_compra!inner(estado)", { count: "exact", head: true })
    .eq("reclamo", "abierto").neq("pedidos_compra.estado", "anulado");
  // Por controlar: lo recibido sin revisar y lo que el proveedor repuso.
  const { count: porControlar } = await ctx.supabase.from("controles_calidad").select("id, pedidos_compra!inner(estado)", { count: "exact", head: true })
    .or("aprobadas.is.null,reposicion_por_revisar.gt.0").neq("pedidos_compra.estado", "anulado");
  return (
    <NavShell pendientes={{ "/control": porControlar ?? 0, "/reclamos": count ?? 0, "/facturas": sinFactura }} empresa={ctx.orgNombre} email={ctx.user.email ?? ""}>{children}</NavShell>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
    <Splash />
    <Suspense fallback={<div className="relative h-full"><Cargando /></div>}>
      <Shell>{children}</Shell>
    </Suspense>
    </>
  );
}
