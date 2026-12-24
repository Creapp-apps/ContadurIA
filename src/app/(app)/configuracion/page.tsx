import { Suspense } from "react";
import { Cargando } from "@/components/shell/cargando";
import { getContext } from "@/lib/auth";
import { opcionesDe } from "@/lib/campos";
import { ConfigView } from "@/components/config/config-view";

async function Datos() {
  const { supabase, orgId, orgNombre, rol, user } = await getContext();
  const [{ data: miembros }, { data: campos }, { data: fijos }] = await Promise.all([
    supabase.rpc("miembros_de", { p_org: orgId }),
    supabase.from("campos_personalizados").select("*").eq("entidad", "proveedor").order("orden"),
    supabase.from("campos_fijos_config").select("clave, etiqueta, oculto").eq("entidad", "proveedor"),
  ]);
  return <ConfigView empresa={orgNombre} rol={rol} yo={user.id} miembros={miembros ?? []} campos={(campos ?? []).map((c) => ({ id: c.id, clave: c.clave, etiqueta: c.etiqueta, tipo_dato: c.tipo_dato, obligatorio: c.obligatorio, grupo: c.grupo, opciones: opcionesDe(c.opciones), activo: c.activo }))} fijos={fijos ?? []} />;
}
export default function Page() {
  return <main className="flex min-w-0 flex-1 flex-col gap-4 overflow-auto p-6"><Suspense fallback={<Cargando ruta="/configuracion" />}><Datos /></Suspense></main>;
}
