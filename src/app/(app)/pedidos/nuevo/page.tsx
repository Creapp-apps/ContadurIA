import { Suspense } from "react";
import { cargarEditor } from "@/components/pedidos/cargar";
import { PedidoEditor } from "@/components/pedidos/pedido-editor";

async function Datos() {
  const d = await cargarEditor();
  return <PedidoEditor {...d} pedido={null} />;
}
export default function Page() {
  return <main className="flex min-w-0 flex-1 flex-col gap-4 overflow-auto p-6"><Suspense fallback={<div className="text-ink-40">Cargando…</div>}><Datos /></Suspense></main>;
}
