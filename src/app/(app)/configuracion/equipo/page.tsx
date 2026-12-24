import { Suspense } from "react";
import { EquipoSection } from "@/components/config/equipo-section";
import { Cargando } from "@/components/shell/cargando";
import { getContext } from "@/lib/auth";

async function Datos() {
  const { supabase, orgId, rol, user } = await getContext();
  const { data: miembros } = await supabase.rpc("miembros_de", { p_org: orgId });
  return <EquipoSection rol={rol} yo={user.id} miembros={miembros ?? []} />;
}
export default function Page() {
  return <Suspense fallback={<Cargando ruta="/configuracion" />}><Datos /></Suspense>;
}
