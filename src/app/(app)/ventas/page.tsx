import { Suspense } from "react";
import { Cargando } from "@/components/shell/cargando";
import { VentasView, type Venta } from "@/components/ventas/ventas-view";
import { getContext } from "@/lib/auth";
import { cargarCapas, todo } from "@/lib/capas";

async function Datos() {
  const { supabase, puedeEscribir } = await getContext();
  const [ventas, stock] = await Promise.all([
    todo((d) => supabase.from("ventas").select("id, numero, fecha, cliente, total, anulada_at, venta_items(producto_id, cantidad, precio_unitario, productos(nombre))")
      .order("numero", { ascending: false }).range(d, d + 999)),
    cargarCapas(supabase),
  ]);
  const lista: Venta[] = ventas.map((v) => ({ id: v.id, numero: v.numero, fecha: v.fecha, cliente: v.cliente, total: Number(v.total), anulada: !!v.anulada_at,
    items: v.venta_items.map((i) => ({ producto: i.productos?.nombre ?? "—", cantidad: Number(i.cantidad), precio: Number(i.precio_unitario) })) }));
  return <VentasView ventas={lista} stock={stock} puedeEscribir={puedeEscribir} hoy={new Date().toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" })} />;
}
export default function Page() {
  return <main className="flex min-w-0 flex-1 flex-col gap-4 overflow-auto p-6"><Suspense fallback={<Cargando ruta="/ventas" />}><Datos /></Suspense></main>;
}
