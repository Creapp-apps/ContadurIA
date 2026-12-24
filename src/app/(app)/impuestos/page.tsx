import { Suspense } from "react";
import { Cargando } from "@/components/shell/cargando";
import { getContext } from "@/lib/auth";
import { ImpuestosView } from "@/components/impuestos/impuestos-view";

async function Datos() {
  const { supabase } = await getContext();
  const { data } = await supabase.from("v_impuestos_mensual").select("mes, tipo, recuperable, monto").order("mes");
  const filas = (data ?? []).map((r) => ({ mes: String(r.mes).slice(0, 7), tipo: String(r.tipo), recuperable: !!r.recuperable, monto: Number(r.monto) }));
  return <ImpuestosView filas={filas} />;
}
export default function Page() {
  return <main className="flex min-w-0 flex-1 flex-col gap-4 overflow-auto p-6"><Suspense fallback={<Cargando ruta="/impuestos" />}><Datos /></Suspense></main>;
}
