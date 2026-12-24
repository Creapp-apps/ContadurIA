import { Suspense } from "react";
import { Cargando } from "@/components/shell/cargando";
import { getContext } from "@/lib/auth";
import { AuditoriaView } from "@/components/auditoria/auditoria-view";

async function Datos() {
  const { supabase, orgId } = await getContext();
  const { data } = await supabase.rpc("auditoria_reciente", { p_org: orgId, p_limite: 300 });
  const filas = (data ?? []).map((a) => ({ id: Number(a.id), fecha: a.created_at, autor: a.autor, tabla: a.tabla, operacion: a.operacion, cambios: a.cambios as Record<string, { de: unknown; a: unknown }> | null, posterior: a.posterior as Record<string, unknown> | null, anterior: a.anterior as Record<string, unknown> | null }));
  return <AuditoriaView filas={filas} />;
}
export default function Page() {
  return <main className="flex min-w-0 flex-1 flex-col gap-4 overflow-auto p-6"><Suspense fallback={<Cargando ruta="/auditoria" />}><Datos /></Suspense></main>;
}
