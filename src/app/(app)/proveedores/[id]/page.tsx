import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ProveedorPagina } from "@/components/proveedores/proveedor-pagina";
import { Cargando } from "@/components/shell/cargando";
import { getContext } from "@/lib/auth";
import { opcionesDe } from "@/lib/campos";
import { todo } from "@/lib/capas";

async function Datos({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const [{ id }, { tab }, { supabase }] = await Promise.all([params, searchParams, getContext()]);
  const [{ data: proveedor }, { data: deuda }, { data: campos }, { data: fijos }, { count }, pedidos] = await Promise.all([
    supabase.from("proveedores").select("*").eq("id", id).maybeSingle(),
    supabase.from("v_deuda_proveedores").select("deuda, proximo_vencimiento").eq("proveedor_id", id).maybeSingle(),
    supabase.from("campos_personalizados").select("clave, etiqueta, tipo_dato, obligatorio, grupo, opciones").eq("entidad", "proveedor").eq("activo", true).order("orden"),
    supabase.from("campos_fijos_config").select("clave, etiqueta, oculto").eq("entidad", "proveedor"),
    supabase.from("proveedor_precios").select("id", { count: "exact", head: true }).eq("proveedor_id", id),
    todo((d) => supabase.from("pedidos_compra")
      .select("*, pedido_items(cantidad, cantidad_recibida, movimientos_stock(id)), controles_calidad(aprobadas, rechazadas, reclamo, controlado_at, resuelto_at)")
      .eq("proveedor_id", id).order("numero").range(d, d + 999)),
  ]);
  if (!proveedor) notFound();
  return (
    <ProveedorPagina
      proveedor={{ ...proveedor, deuda: Number(deuda?.deuda ?? 0), proximo_vencimiento: deuda?.proximo_vencimiento ?? null, sin_lista: !count, plazo: null }}
      campos={(campos ?? []).map((c) => ({ ...c, opciones: opcionesDe(c.opciones) }))} fijos={fijos ?? []} tab={tab}
      pedidos={pedidos.map(({ pedido_items, controles_calidad, ...p }) => ({
        ...p,
        // Un solo control por renglón: según la relación, Supabase lo devuelve como objeto o como lista.
        controles: [controles_calidad].flat().filter((c) => c != null),
        items: pedido_items.map((i) => ({ cantidad: Number(i.cantidad), cantidad_recibida: i.cantidad_recibida == null ? null : Number(i.cantidad_recibida), en_stock: [i.movimientos_stock].flat().some(Boolean) })),
      }))}
    />
  );
}

export default function Page(props: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  return (
    <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <Suspense fallback={<Cargando ruta="/proveedores" />}>
        <Datos {...props} />
      </Suspense>
    </main>
  );
}
