import { Suspense } from "react";
import { Cargando } from "@/components/shell/cargando";
import { getContext } from "@/lib/auth";
import { PedidosView } from "@/components/pedidos/pedidos-view";

async function Datos() {
  const { supabase, puedeEscribir } = await getContext();
  const { data } = await supabase
    .from("pedidos_compra")
    .select("id, numero, fecha, estado, total, proveedores(nombre), controles_calidad(aprobadas, reclamo)")
    .order("numero", { ascending: false });
  const filas = (data ?? []).map((p) => ({ id: p.id, numero: p.numero, fecha: p.fecha, estado: p.estado, total: Number(p.total), proveedor: p.proveedores?.nombre ?? "—",
    // Ciclo cerrado: recibido, con todo controlado y sin reclamos abiertos.
    finalizado: p.estado === "recibido" && p.controles_calidad.length > 0 && p.controles_calidad.every((c) => c.aprobadas != null && c.reclamo !== "abierto") }));
  return <PedidosView filas={filas} puedeEscribir={puedeEscribir} />;
}

export default function Page() {
  return (
    <main className="flex min-w-0 flex-1 flex-col gap-4 overflow-auto p-6">
      <Suspense fallback={<Cargando ruta="/pedidos" />}><Datos /></Suspense>
    </main>
  );
}
