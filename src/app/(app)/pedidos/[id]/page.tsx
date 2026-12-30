import { Suspense } from "react";
import { Cargando } from "@/components/shell/cargando";
import { notFound } from "next/navigation";
import Link from "next/link";
import { marcasDePedidos } from "@/lib/saldo-favor";
import { formatPesos } from "@/lib/pesos";
import { getContext } from "@/lib/auth";
import { cargarEditor } from "@/components/pedidos/cargar";
import { PedidoEditor } from "@/components/pedidos/pedido-editor";
import { historialPedido } from "@/lib/historial";
import type { ComprobanteDespacho } from "@/lib/despacho";
import { FacturaDelPedido } from "@/components/pedidos/factura-del-pedido";
import { nombreComprobante } from "@/lib/comprobantes";
import { FACTURAS_LEGALES } from "@/lib/facturas";
import { FechasPedido } from "@/components/pedidos/fechas-pedido";

async function Datos({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [d, { supabase, orgId, puedeEscribir }] = await Promise.all([cargarEditor(), getContext()]);
  const [{ data: p }, { data: items }, { data: impuestos }] = await Promise.all([
    supabase.from("pedidos_compra").select("*").eq("id", id).maybeSingle(),
    supabase.from("pedido_items").select("*").eq("pedido_id", id).order("id"),
    supabase.from("impuestos_pedido").select("*").eq("pedido_id", id).order("id"),
  ]);
  if (!p) notFound();
  // Ya validado que el pedido existe (y por lo tanto que "id" es un uuid) antes de armar el filtro.
  const [{ data: filas }, { data: miembros }] = await Promise.all([
    supabase.from("auditoria").select("id, created_at, user_id, tabla, operacion, anterior, posterior, cambios")
      .eq("org_id", orgId).in("tabla", ["pedidos_compra", "pedido_items", "impuestos_pedido", "pagos", "controles_calidad", "reclamo_salidas", "factura_pedido", "factura_cierres"])
      .or(`registro_id.eq.${p.id},anterior->>pedido_id.eq.${p.id},posterior->>pedido_id.eq.${p.id}`)
      .order("id", { ascending: false }).limit(1000),
    supabase.rpc("miembros_de", { p_org: orgId }),
  ]);
  const historial = historialPedido(filas ?? [], new Map((miembros ?? []).map((m) => [m.user_id, m.nombre || m.email])), new Map(d.proveedores.map((x) => [x.id, x.nombre])), p.condicion_iva);
  const { count } = await supabase.from("pagos").select("id", { count: "exact", head: true }).eq("pedido_id", p.id).eq("estado", "pagado");
  const recorrido = p.estado === "en_camino" || p.estado === "recibido";
  const { data: controles } = recorrido ? await supabase.from("controles_calidad").select("controlado_at").eq("pedido_id", p.id).not("controlado_at", "is", null).order("controlado_at", { ascending: false }).limit(1) : { data: null };
  const control = controles?.[0]?.controlado_at;
  const { data: reclamosAbiertos } = await supabase.from("controles_calidad").select("pedido_id").eq("pedido_id", p.id).eq("reclamo", "abierto");
  const marcas = marcasDePedidos(d.saldos, (reclamosAbiertos ?? []).map((c) => c.pedido_id), formatPesos).get(p.id) ?? [];
  // La factura de esta compra, para cargarla desde acá.
  const facturable = ["confirmado", "en_camino", "recibido"].includes(p.estado);
  const proveedor = d.proveedores.find((x) => x.id === p.proveedor_id);
  const { data: vinculadas } = facturable ? await supabase.from("factura_pedido").select("comprobante_id").eq("pedido_id", p.id) : { data: null };
  const ids = (vinculadas ?? []).map((v) => v.comprobante_id);
  const { data: comprobantes } = ids.length ? await supabase.from("comprobantes").select("id, tipo, punto_venta, numero, total").in("id", ids).in("tipo", FACTURAS_LEGALES) : { data: null };
  const facturas = (comprobantes ?? []).map((c) => ({ id: c.id, nombre: nombreComprobante(c.tipo, c.punto_venta, c.numero), total: Number(c.total) }));
  return (
    <>
      {marcas.length > 0 && (
        <div role="status" className="flex flex-wrap items-center gap-2 rounded-xl border border-[#2563eb]/50 bg-[#e5ecf6] px-4 py-2 text-sm">
          <b className="font-semibold">Pendiente en este pedido:</b>
          {marcas.map((m) => <Link key={m} href={m.startsWith("Reclamo") ? "/reclamos" : "/cuentas"} className="underline">{m}</Link>)}
        </div>
      )}
      {recorrido && <FechasPedido key={`${p.fecha_despacho}|${p.fecha_recepcion}|${p.despacho_doc_id}`} envio={Number(p.envio_proveedor)} comprobante={p.despacho_comprobante as ComprobanteDespacho | null} id={p.id} pedido={p.fecha} despacho={p.fecha_despacho} llegada={p.fecha_recepcion}
        control={control ? new Date(control).toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }) : null} recibido={p.estado === "recibido"} puedeEscribir={puedeEscribir} />}
      {facturable && proveedor && <FacturaDelPedido pedidoId={p.id} numero={p.numero} proveedor={{ id: proveedor.id, nombre: proveedor.nombre, cuit: "cuit" in proveedor ? (proveedor.cuit as string | null) : null }} facturas={facturas} puedeEscribir={puedeEscribir} />}
      <PedidoEditor pagado={!!count} historial={historial} {...d} pedido={{ ...p, items: items ?? [], impuestos: impuestos ?? [] }} />
    </>
  );
}
export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return <main className="flex min-w-0 flex-1 flex-col gap-4 overflow-auto p-6"><Suspense fallback={<Cargando ruta="/pedidos" />}><Datos params={params} /></Suspense></main>;
}
