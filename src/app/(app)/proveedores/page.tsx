import { Suspense } from "react";
import { Cargando } from "@/components/shell/cargando";
import { getContext } from "@/lib/auth";
import { ProveedoresView } from "@/components/proveedores/proveedores-view";

async function Datos() {
  const { supabase, puedeEscribir } = await getContext();
  const [{ data: proveedores }, { data: deudas }, { data: campos }] = await Promise.all([
    supabase.from("proveedores").select("*").order("codigo"),
    supabase.from("v_deuda_proveedores").select("proveedor_id, deuda, proximo_vencimiento"),
    supabase.from("campos_personalizados").select("clave, etiqueta, tipo_dato, obligatorio").eq("entidad", "proveedor").eq("activo", true).order("orden"),
  ]);
  const deudaDe = new Map((deudas ?? []).map((d) => [d.proveedor_id, d]));
  const filas = (proveedores ?? []).map((p) => ({
    ...p,
    deuda: Number(deudaDe.get(p.id)?.deuda ?? 0),
    proximo_vencimiento: deudaDe.get(p.id)?.proximo_vencimiento ?? null,
  }));
  return <ProveedoresView filas={filas} campos={campos ?? []} puedeEscribir={puedeEscribir} />;
}

export default function Page() {
  return (
    <main className="flex min-w-0 flex-1 flex-col gap-4 overflow-auto p-6">
      <Suspense fallback={<Cargando ruta="/proveedores" />}>
        <Datos />
      </Suspense>
    </main>
  );
}
