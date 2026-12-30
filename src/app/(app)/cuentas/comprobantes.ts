"use server";
import { getContext } from "@/lib/auth";
import { datosOrden } from "@/app/(app)/pedidos/actions";
import { nombreComprobante } from "@/lib/comprobantes";
import { FACTURAS_LEGALES } from "@/lib/facturas";
import { chipsDe, devolucionDeRuta, numeroOP, pagoDeRuta, type Chip } from "@/lib/orden-pago";

export type Archivo = { id: string; nombre: string; mime: string | null; url: string };
export type PagoDoc = {
  id: string; numero: string; fecha: string | null; monto: number; forma: string; anulado: boolean; cotizacion: number | null;
  recibos: Archivo[];
};
export type Legajo = {
  puedeEscribir: boolean;
  proveedor: { id: string; nombre: string; cuit: string | null };
  empresa: { nombre: string; cuit: string | null };
  pedido: Awaited<ReturnType<typeof datosOrden>>;
  facturas: { id: string; nombre: string; total: number; archivos: Archivo[] }[];
  pagos: PagoDoc[];
};

/** Todo lo que respalda una compra: orden de pedido, factura, órdenes de pago y sus comprobantes. */
export async function legajoDe(pedidoId: string | null, pagoId: string | null): Promise<Legajo | null> {
  const ctx = await getContext();
  const db = ctx.supabase;
  if (!pedidoId && !pagoId) return null;
  // Con solo el pago alcanza: la orden sale de él, y así la numeración es la misma desde cualquier pantalla.
  const pid = pedidoId ?? (await db.from("pagos").select("pedido_id").eq("id", pagoId!).maybeSingle()).data?.pedido_id ?? null;
  const consulta = db.from("pagos").select("id, proveedor_id, pedido_id, monto, medio, observaciones, cotizacion, estado, fecha_pago, created_at");
  const { data: filas } = await (pid ? consulta.eq("pedido_id", pid) : consulta.eq("id", pagoId!)).order("created_at");
  const pedido = pid ? await datosOrden(pid) : null;
  const { data: compra } = pid ? await db.from("pedidos_compra").select("proveedor_id, numero").eq("id", pid).maybeSingle() : { data: null };
  const proveedorId = compra?.proveedor_id ?? filas?.[0]?.proveedor_id;
  if (!proveedorId) return null;

  const [{ data: proveedor }, { data: org }, { data: vinculos }, { data: docs }] = await Promise.all([
    db.from("proveedores").select("id, nombre, cuit").eq("id", proveedorId).single(),
    db.from("organizations").select("nombre, razon_social, cuit").eq("id", ctx.orgId).maybeSingle(),
    pid ? db.from("factura_pedido").select("comprobante_id").eq("pedido_id", pid) : Promise.resolve({ data: [] as { comprobante_id: string }[] }),
    db.from("proveedor_documentos").select("id, nombre, mime, storage_path, comprobante_id").eq("proveedor_id", proveedorId).order("created_at").limit(1000),
  ]);
  if (!proveedor) return null;
  const ids = (vinculos ?? []).map((v) => v.comprobante_id);
  const { data: facturas } = ids.length ? await db.from("comprobantes").select("id, tipo, punto_venta, numero, total").in("id", ids).in("tipo", FACTURAS_LEGALES) : { data: [] };
  const firmar = async (d: NonNullable<typeof docs>[number]): Promise<Archivo[]> => {
    const { data } = await db.storage.from("proveedores-docs").createSignedUrl(d.storage_path, 600);
    return data ? [{ id: d.id, nombre: d.nombre, mime: d.mime, url: data.signedUrl }] : [];
  };
  const archivos = async (lista: NonNullable<typeof docs>) => (await Promise.all(lista.map(firmar))).flat();

  return {
    puedeEscribir: ctx.puedeEscribir,
    proveedor,
    empresa: { nombre: org?.razon_social || org?.nombre || ctx.orgNombre, cuit: org?.cuit ?? null },
    pedido,
    facturas: await Promise.all((facturas ?? []).map(async (f) => ({
      id: f.id, nombre: nombreComprobante(f.tipo, f.punto_venta, f.numero), total: Number(f.total),
      archivos: await archivos((docs ?? []).filter((d) => d.comprobante_id === f.id)),
    }))),
    // Los pagos pendientes todavía no tienen orden de pago.
    pagos: await Promise.all((filas ?? []).filter((g) => g.estado !== "pendiente" && (!pagoId || g.id === pagoId)).map(async (g) => ({
      id: g.id, numero: numeroOP(compra?.numero ?? null, filas ?? [], g.id), fecha: g.fecha_pago, monto: Number(g.monto),
      forma: [g.medio, g.observaciones].filter(Boolean).join(" · ") || "Sin especificar", anulado: g.estado === "anulado",
      cotizacion: g.cotizacion == null ? null : Number(g.cotizacion),
      recibos: await archivos((docs ?? []).filter((d) => pagoDeRuta(d.storage_path) === g.id)),
    }))),
  };
}

export type CompraConDocs = { pedidoId: string; numero: number; fecha: string; total: number; chips: Chip[] };

/** Las compras de un proveedor con lo que respalda a cada una, para su legajo. */
export async function comprasDelProveedor(proveedorId: string): Promise<CompraConDocs[]> {
  const { supabase: db } = await getContext();
  const [{ data: pedidos }, { data: pagos }, { data: docs }] = await Promise.all([
    db.from("pedidos_compra").select("id, numero, fecha, total, estado, factura_pedido(comprobante_id)").eq("proveedor_id", proveedorId).neq("estado", "borrador").order("numero", { ascending: false }).limit(200),
    db.from("pagos").select("id, pedido_id").eq("proveedor_id", proveedorId).eq("estado", "pagado").is("nota_credito_id", null).is("favor_origen", null).limit(1000),
    db.from("proveedor_documentos").select("storage_path").eq("proveedor_id", proveedorId).like("storage_path", "%/pago-%").limit(1000),
  ]);
  const conRecibo = new Set((docs ?? []).flatMap((d) => pagoDeRuta(d.storage_path) ?? []));
  return (pedidos ?? []).flatMap((p) => {
    const propios = (pagos ?? []).filter((g) => g.pedido_id === p.id).map((g) => g.id);
    if (p.estado === "anulado" && !propios.length) return [];
    const facturas = Array.isArray(p.factura_pedido) ? p.factura_pedido.length : p.factura_pedido ? 1 : 0;
    return [{ pedidoId: p.id, numero: p.numero, fecha: p.fecha, total: Number(p.total), chips: chipsDe({ pedido: true, facturas, pagos: propios, conRecibo }) }];
  });
}

export type Devuelto = { puedeEscribir: boolean; proveedorId: string; monto: number; fecha: string | null; detalle: string; archivos: Archivo[]; aplicada: boolean };

/** Lo que el proveedor devolvió por un reclamo, con el comprobante que se le haya adjuntado. */
export async function devolucionDe(controlId: string): Promise<Devuelto | null> {
  const ctx = await getContext();
  const db = ctx.supabase;
  const { data: c } = await db.from("controles_calidad").select("descripcion, reintegro_monto, reintegro_fecha, pedidos_compra(numero, proveedor_id)").eq("id", controlId).maybeSingle();
  if (!c?.pedidos_compra?.proveedor_id) return null;
  const proveedorId = c.pedidos_compra.proveedor_id;
  const { data: docs } = await db.from("proveedor_documentos").select("id, nombre, mime, storage_path, comprobante_id").eq("proveedor_id", proveedorId).like("storage_path", "%/devolucion-%").order("created_at").limit(1000);
  const archivos = await Promise.all((docs ?? []).filter((d) => devolucionDeRuta(d.storage_path) === controlId).map(async (d) => {
    const { data } = await db.storage.from("proveedores-docs").createSignedUrl(d.storage_path, 600);
    return data ? [{ id: d.id, nombre: d.nombre, mime: d.mime, url: data.signedUrl }] : [];
  }));
  return { puedeEscribir: ctx.puedeEscribir, proveedorId, monto: Number(c.reintegro_monto ?? 0), fecha: c.reintegro_fecha, detalle: `Orden #${String(c.pedidos_compra.numero).padStart(5, "0")} · ${c.descripcion}`, archivos: archivos.flat(), aplicada: (docs ?? []).some((d) => d.comprobante_id && devolucionDeRuta(d.storage_path) === controlId) };
}
