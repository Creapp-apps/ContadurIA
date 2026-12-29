import { Suspense } from "react";
import { Cargando } from "@/components/shell/cargando";
import { getContext } from "@/lib/auth";
import { opcionesDe } from "@/lib/campos";
import { todo } from "@/lib/capas";
import { plazosReales } from "@/lib/plazos";
import { ProveedoresView } from "@/components/proveedores/proveedores-view";

async function Datos() {
  const { supabase, puedeEscribir } = await getContext();
  const [{ data: proveedores }, { data: deudas }, { data: campos }, { data: fijos }, precios, recibidos] = await Promise.all([
    supabase.from("proveedores").select("*").order("codigo"),
    supabase.from("v_deuda_proveedores").select("proveedor_id, deuda, proximo_vencimiento"),
    supabase.from("campos_personalizados").select("clave, etiqueta, tipo_dato, obligatorio, grupo, opciones").eq("entidad", "proveedor").eq("activo", true).order("orden"),
    supabase.from("campos_fijos_config").select("clave, etiqueta, oculto").eq("entidad", "proveedor"),
    todo((d) => supabase.from("proveedor_precios").select("proveedor_id").order("id").range(d, d + 999)),
    todo((d) => supabase.from("pedidos_compra").select("proveedor_id, fecha, fecha_despacho, fecha_recepcion").eq("estado", "recibido").order("id").range(d, d + 999)),
  ]);
  const plazos = plazosReales(recibidos);
  const conLista = new Set(precios.map((x) => x.proveedor_id));
  const deudaDe = new Map((deudas ?? []).map((d) => [d.proveedor_id, d]));
  const filas = (proveedores ?? []).map((p) => ({
    ...p,
    sin_lista: !conLista.has(p.id),
    plazo: plazos.get(p.id) ?? null,
    deuda: Number(deudaDe.get(p.id)?.deuda ?? 0),
    proximo_vencimiento: deudaDe.get(p.id)?.proximo_vencimiento ?? null,
  }));
  return <ProveedoresView filas={filas} campos={(campos ?? []).map((c) => ({ ...c, opciones: opcionesDe(c.opciones) }))} fijos={fijos ?? []} puedeEscribir={puedeEscribir} />;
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
