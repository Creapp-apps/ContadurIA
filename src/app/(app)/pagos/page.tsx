import { Suspense } from "react";
import { Cargando } from "@/components/shell/cargando";
import { getContext } from "@/lib/auth";
import { PagosView } from "@/components/pagos/pagos-view";

async function Datos() {
  const { supabase, puedeEscribir } = await getContext();
  const [{ data: pagos }, { data: provs }] = await Promise.all([
    supabase.from("v_pagos").select("*").order("fecha_vencimiento"),
    supabase.from("proveedores").select("id, nombre").eq("estado", "activo").order("nombre"),
  ]);
  const filas = (pagos ?? []).map((p) => ({
    id: p.id!, proveedor: p.proveedor_nombre ?? "—", comprobante: p.comprobante, monto: Number(p.monto), vencimiento: p.fecha_vencimiento!,
    estado: p.estado!, medio: p.medio, fecha_pago: p.fecha_pago, dias: Number(p.dias ?? 0),
    usd: p.saldo_usd == null ? null : { saldo: Number(p.saldo_usd), restoArs: Number(p.resto_ars) },
  }));
  return <PagosView filas={filas} proveedores={provs ?? []} puedeEscribir={puedeEscribir} />;
}
export default function Page() {
  return <main className="flex min-w-0 flex-1 flex-col gap-4 overflow-auto p-6"><Suspense fallback={<Cargando ruta="/pagos" />}><Datos /></Suspense></main>;
}
