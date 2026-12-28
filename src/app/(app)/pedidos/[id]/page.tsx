import { Suspense } from "react";
import { Cargando } from "@/components/shell/cargando";
import { notFound } from "next/navigation";
import { getContext } from "@/lib/auth";
import { cargarEditor } from "@/components/pedidos/cargar";
import { PedidoEditor } from "@/components/pedidos/pedido-editor";
import { historialPedido } from "@/lib/historial";

async function Datos({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [d, { supabase, orgId }] = await Promise.all([cargarEditor(), getContext()]);
  const [{ data: p }, { data: items }, { data: impuestos }] = await Promise.all([
    supabase.from("pedidos_compra").select("*").eq("id", id).maybeSingle(),
    supabase.from("pedido_items").select("*").eq("pedido_id", id).order("id"),
    supabase.from("impuestos_pedido").select("*").eq("pedido_id", id).order("id"),
  ]);
  if (!p) notFound();
  // Ya validado que el pedido existe (y por lo tanto que "id" es un uuid) antes de armar el filtro.
  const [{ data: filas }, { data: miembros }] = await Promise.all([
    supabase.from("auditoria").select("id, created_at, user_id, tabla, operacion, anterior, posterior, cambios")
      .eq("org_id", orgId).in("tabla", ["pedidos_compra", "pedido_items", "impuestos_pedido", "pagos", "controles_calidad"])
      .or(`registro_id.eq.${p.id},anterior->>pedido_id.eq.${p.id},posterior->>pedido_id.eq.${p.id}`)
      .order("id", { ascending: false }).limit(1000),
    supabase.rpc("miembros_de", { p_org: orgId }),
  ]);
  const historial = historialPedido(filas ?? [], new Map((miembros ?? []).map((m) => [m.user_id, m.nombre || m.email])), new Map(d.proveedores.map((x) => [x.id, x.nombre])), p.condicion_iva);
  const { count } = await supabase.from("pagos").select("id", { count: "exact", head: true }).eq("pedido_id", p.id).eq("estado", "pagado");
  return <PedidoEditor pagado={!!count} historial={historial} {...d} pedido={{ ...p, items: items ?? [], impuestos: impuestos ?? [] }} />;
}
export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return <main className="flex min-w-0 flex-1 flex-col gap-4 overflow-auto p-6"><Suspense fallback={<Cargando ruta="/pedidos" />}><Datos params={params} /></Suspense></main>;
}
