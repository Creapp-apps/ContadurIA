import { Suspense } from "react";
import { ReclamosView, type ReclamoVista } from "@/components/reclamos/reclamos-view";
import { Cargando } from "@/components/shell/cargando";
import { getContext } from "@/lib/auth";
import { todo } from "@/lib/capas";
import { fletePorUnidad } from "@/lib/reclamos";
import { pasosReclamo } from "@/lib/pasos-reclamo";
import { formatPesos } from "@/lib/pesos";

const dia = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });

async function Datos() {
  const { supabase, puedeEscribir, orgNombre, orgId } = await getContext();
  const [{ data: org }, controles, notas] = await Promise.all([
    supabase.from("organizations").select("cuit, domicilio, telefono").eq("id", orgId).maybeSingle(),
    todo((d) => supabase.from("controles_calidad")
      .select("id, descripcion, cantidad, rechazadas, repuestas, motivo, reclamo, reclamo_nota, reposicion_por_revisar, reintegro_monto, en_fallado, reclamo_salidas(cantidad), controlado_at, resuelto_at, created_at, pedido_id, pedidos_compra(numero, estado, envio_proveedor, proveedores(nombre, nombre_contacto, telefono), pedido_items(cantidad, cantidad_recibida)), pedido_items(precio_unitario, color)")
      .not("reclamo", "is", null).order("id").range(d, d + 999)),
    todo((d) => supabase.from("reclamo_notas").select("id, control_id, texto, usuario_nombre, created_at").order("created_at").order("id").range(d, d + 999)),
  ]);
  // El paso a paso sale del registro de cambios de cada control, de a tandas para no armar una consulta enorme.
  const ids = controles.map((c) => c.id);
  const cambios = (await Promise.all(Array.from({ length: Math.ceil(ids.length / 100) }, (_, i) =>
    todo((d) => supabase.from("auditoria").select("id, registro_id, created_at, anterior, posterior").eq("org_id", orgId).eq("tabla", "controles_calidad").in("registro_id", ids.slice(i * 100, i * 100 + 100)).order("id").range(d, d + 999))))).flat();
  const pasos = (id: string) => cambios.filter((a) => a.registro_id === id).flatMap((a) =>
    pasosReclamo(a.anterior as Record<string, unknown> | null, a.posterior as Record<string, unknown> | null, formatPesos).map((p) => ({ fecha: dia(a.created_at), titulo: p.titulo })));
  const reclamos: ReclamoVista[] = controles.filter((c) => c.pedidos_compra && c.pedidos_compra.estado !== "anulado").map((c) => ({
    id: c.id, producto: c.descripcion, color: c.pedido_items?.color ?? null, precio: Number(c.pedido_items?.precio_unitario ?? 0),
    cantidad: Number(c.cantidad), sinRevisar: false, repuestas: Number(c.repuestas), rechazadas: Number(c.rechazadas) - (c.reclamo === "repuesto" ? 0 : Number(c.repuestas)), motivo: c.motivo, reclamo: c.reclamo, nota: c.reclamo_nota,
    fletePorUnidad: fletePorUnidad(Number(c.pedidos_compra!.envio_proveedor), c.pedidos_compra!.pedido_items), porRevisar: Number(c.reposicion_por_revisar),
    numero: c.pedidos_compra!.numero, pedidoId: c.pedido_id, proveedor: c.pedidos_compra!.proveedores?.nombre ?? "Proveedor",
    contacto: c.pedidos_compra!.proveedores?.nombre_contacto ?? "", telefono: c.pedidos_compra!.proveedores?.telefono ?? null,
    pasos: pasos(c.id), reintegro: c.reintegro_monto == null ? null : Number(c.reintegro_monto), fallado: Number(c.en_fallado) - c.reclamo_salidas.reduce((t, s) => t + Number(s.cantidad), 0),
    fecha: dia(c.controlado_at ?? c.created_at), resuelto: c.resuelto_at ? dia(c.resuelto_at) : null,
    notas: notas.filter((n) => n.control_id === c.id).map((n) => ({ id: n.id, texto: n.texto, autor: n.usuario_nombre, fecha: dia(n.created_at) })),
  })).sort((a, b) => b.fecha.localeCompare(a.fecha) || b.numero - a.numero);
  return <ReclamosView reclamos={reclamos} hoy={dia(new Date().toISOString())} puedeEscribir={puedeEscribir} empresa={{ nombre: orgNombre, cuit: org?.cuit ?? null, domicilio: org?.domicilio ?? null, telefono: org?.telefono ?? null }} />;
}
export default function Page() {
  return <main className="flex min-w-0 flex-1 flex-col gap-4 overflow-auto p-6"><Suspense fallback={<Cargando ruta="/reclamos" />}><Datos /></Suspense></main>;
}
