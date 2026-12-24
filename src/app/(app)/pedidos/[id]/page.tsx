import { Suspense } from "react";
import { Cargando } from "@/components/shell/cargando";
import { notFound } from "next/navigation";
import { getContext } from "@/lib/auth";
import { cargarEditor } from "@/components/pedidos/cargar";
import { PedidoEditor } from "@/components/pedidos/pedido-editor";

async function Datos({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [d, { supabase }] = await Promise.all([cargarEditor(), getContext()]);
  const [{ data: p }, { data: items }, { data: impuestos }] = await Promise.all([
    supabase.from("pedidos_compra").select("*").eq("id", id).maybeSingle(),
    supabase.from("pedido_items").select("*").eq("pedido_id", id).order("id"),
    supabase.from("impuestos_pedido").select("*").eq("pedido_id", id).order("id"),
  ]);
  if (!p) notFound();
  return <PedidoEditor {...d} pedido={{ ...p, items: items ?? [], impuestos: impuestos ?? [] }} />;
}
export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return <main className="flex min-w-0 flex-1 flex-col gap-4 overflow-auto p-6"><Suspense fallback={<Cargando ruta="/pedidos" />}><Datos params={params} /></Suspense></main>;
}
