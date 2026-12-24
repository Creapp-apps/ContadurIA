import { Suspense } from "react";
import { Cargando } from "@/components/shell/cargando";
import { getContext } from "@/lib/auth";
import { ConfigView } from "@/components/config/config-view";

async function Datos() {
  const { supabase, orgId, orgNombre, rol, user } = await getContext();
  const [{ data: miembros }, { data: campos }] = await Promise.all([
    supabase.rpc("miembros_de", { p_org: orgId }),
    supabase.from("campos_personalizados").select("*").order("entidad").order("orden"),
  ]);
  return <ConfigView empresa={orgNombre} rol={rol} yo={user.id} miembros={miembros ?? []} campos={campos ?? []} />;
}
export default function Page() {
  return <main className="flex min-w-0 flex-1 flex-col gap-4 overflow-auto p-6"><Suspense fallback={<Cargando ruta="/configuracion" />}><Datos /></Suspense></main>;
}
