"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getContext } from "@/lib/auth";
import { nombreComprobante, TIPOS_COMPROBANTE } from "@/lib/comprobantes";
import { formatoCuit } from "@/lib/proveedor-schema";
import { cuitValido } from "@/lib/validaciones";

const txt = (max: number) => z.string().trim().max(max).transform((v) => v || null);
const importe = z.number().finite().min(-999_999_999_999).max(999_999_999_999).nullable();
const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Revisá las fechas.");

const esquema = z.object({
  proveedor_id: z.uuid().nullable(),
  proveedor: z.object({
    nombre: z.string().trim().max(200),
    cuit: z.string().trim().refine((v) => !v || cuitValido(v), "El CUIT del proveedor no es válido. Corregilo o dejalo vacío.").transform((v) => (v ? formatoCuit(v) : null)),
    condicion_iva: z.enum(["responsable_inscripto", "monotributo", "exento", "consumidor_final", ""]),
    direccion: txt(200),
  }),
  comprobante: z.object({
    tipo: z.enum(TIPOS_COMPROBANTE.map(([k]) => k)),
    punto_venta: z.number().int().min(0).max(99999).nullable(),
    numero: z.number().int().min(0).max(999_999_999_999).nullable(),
    fecha, fecha_vencimiento: fecha.nullable(),
    cae: txt(20), observaciones: txt(1000),
    neto: importe, iva: importe, percepciones: importe, otros: importe,
    total: z.number({ error: "Falta el total." }).finite().min(0, "El total no puede ser negativo.").max(999_999_999_999),
  }),
  items: z.array(z.object({
    codigo: txt(60),
    descripcion: z.string().trim().min(1, "Hay un renglón sin descripción.").max(300),
    cantidad: importe, unidad: txt(30), precio_unitario: importe,
    alicuota_iva: z.number().min(0).max(100).nullable(),
    importe,
  })).max(500),
  generar_deuda: z.boolean(),
  otra_compra: z.boolean().optional(),
});

export type ComprobantePayload = z.input<typeof esquema>;
export type GuardadoComprobante = { ok: true; comprobanteId: string; proveedorId: string; proveedorNuevo: boolean } | { ok: false; error: string };

export async function guardarComprobante(payload: ComprobantePayload): Promise<GuardadoComprobante> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return { ok: false, error: "Tu rol solo permite ver los datos." };
  const p = esquema.safeParse(payload);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const d = p.data;
  if (!d.proveedor_id && !d.proveedor.nombre) return { ok: false, error: "Falta el nombre del proveedor." };
  if (d.generar_deuda && (d.comprobante.total <= 0 || d.comprobante.tipo === "nota_credito" || d.comprobante.tipo === "presupuesto"))
    return { ok: false, error: "Este comprobante no puede generar una deuda." };

  const c = d.comprobante;
  const { data, error } = await ctx.supabase.rpc("guardar_comprobante", {
    p_org: ctx.orgId,
    p: { ...d, etiqueta: nombreComprobante(c.tipo, c.punto_venta, c.numero) },
  });
  if (error) {
    if (error.message.includes("pedidos impagos")) return { ok: false, error: `${error.message} Si es otra compra, tildalo abajo; si no, destildá «Falta pagarlo».` };
    if (error.code === "23505") return { ok: false, error: d.proveedor_id ? "Este comprobante ya está cargado para este proveedor." : "Ya existe un proveedor o comprobante con esos datos." };
    return { ok: false, error: "No pudimos guardar el comprobante. Probá de nuevo." };
  }
  const r = data as { comprobante_id: string; proveedor_id: string; proveedor_nuevo: boolean };
  revalidatePath("/proveedores");
  revalidatePath("/pagos");
  return { ok: true, comprobanteId: r.comprobante_id, proveedorId: r.proveedor_id, proveedorNuevo: r.proveedor_nuevo };
}

export type Comprobante = {
  id: string; tipo: string; punto_venta: number | null; numero: number | null; fecha: string; total: number; pago_id: string | null;
  comprobante_items: { id: string; orden: number; codigo: string | null; descripcion: string; cantidad: number | null; precio_unitario: number | null; importe: number | null }[];
};

export async function listarComprobantes(proveedorId: string): Promise<Comprobante[]> {
  const ctx = await getContext();
  const { data } = await ctx.supabase.from("comprobantes")
    .select("id, tipo, punto_venta, numero, fecha, total, pago_id, comprobante_items(id, orden, codigo, descripcion, cantidad, precio_unitario, importe)")
    .eq("proveedor_id", proveedorId).order("fecha", { ascending: false }).order("orden", { referencedTable: "comprobante_items" }).limit(300);
  return (data ?? []) as unknown as Comprobante[];
}

export async function eliminarComprobante(id: string): Promise<{ ok: boolean; message?: string }> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return { ok: false, message: "Tu rol solo permite ver los datos." };
  const { error } = await ctx.supabase.from("comprobantes").delete().eq("id", id);
  return error ? { ok: false, message: "No pudimos eliminar el comprobante." } : { ok: true };
}

/** Pedidos del proveedor cuya deuda ya está en Pagos: para no cargarla dos veces con la factura. */
export async function deudaDePedidos(proveedorId: string): Promise<{ pedido: string; monto: number }[]> {
  const ctx = await getContext();
  if (!z.uuid().safeParse(proveedorId).success) return [];
  const { data } = await ctx.supabase.from("pagos").select("comprobante, monto").eq("proveedor_id", proveedorId).eq("estado", "pendiente").not("pedido_id", "is", null).order("comprobante");
  return (data ?? []).map((g) => ({ pedido: g.comprobante ?? "Pedido", monto: Number(g.monto) }));
}
