"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prepararSubida, registrarDocumento, urlDocumento } from "@/app/(app)/proveedores/archivos-actions";
import { getContext } from "@/lib/auth";
import { limpiarDespacho, type ComprobanteDespacho, type DatosDespacho } from "@/lib/despacho";
import { DESPACHO_ANTES, despachoInvalido, hoyAR } from "@/lib/fechas";
import type { Json } from "@/types/database";

type Res = { ok: true } | { ok: false; error: string };
const SOLO_VER = { ok: false, error: "Tu rol solo permite ver los datos." } as const;

async function pedidoDe(id: string) {
  const ctx = await getContext();
  if (!z.uuid().safeParse(id).success) return { ctx, p: null };
  const { data: p } = await ctx.supabase.from("pedidos_compra").select("id, numero, proveedor_id, fecha, estado, envio_proveedor, despacho_doc_id, despacho_comprobante").eq("id", id).maybeSingle();
  return { ctx, p };
}

function refrescar(id: string) {
  revalidatePath("/pipeline"); revalidatePath("/pedidos"); revalidatePath(`/pedidos/${id}`); revalidatePath("/pagos"); revalidatePath("/");
}

export async function despachoDe(pedidoId: string): Promise<{ fecha: string; comprobante: ComprobanteDespacho | null } | null> {
  const { p } = await pedidoDe(pedidoId);
  return p ? { fecha: p.fecha, comprobante: p.despacho_comprobante as ComprobanteDespacho | null } : null;
}

export async function verComprobante(pedidoId: string) {
  const { p } = await pedidoDe(pedidoId);
  return p?.despacho_doc_id ? urlDocumento(p.despacho_doc_id) : { ok: false, message: "Este pedido no tiene comprobante." };
}

export async function prepararComprobante(pedidoId: string, nombre: string) {
  const { p } = await pedidoDe(pedidoId);
  return p ? prepararSubida(p.proveedor_id, nombre) : { ok: false, message: "El pedido no existe." };
}

/** Deja el papel en el legajo del proveedor y lo pega al pedido. Con `aplicarCosto`, el envío pasa a ser el del papel. */
export async function adjuntarComprobante(pedidoId: string, archivo: { path: string; nombre: string; mime: string; tamano: number }, datos: DatosDespacho, leido: DatosDespacho | null, aplicarCosto: boolean): Promise<Res> {
  const { ctx, p } = await pedidoDe(pedidoId);
  if (!ctx.puedeEscribir) return SOLO_VER;
  if (!p || p.estado === "anulado") return { ok: false, error: "El pedido no existe o está anulado." };
  const d = limpiarDespacho(datos);
  if (!d.fecha) return { ok: false, error: "Falta la fecha de despacho que figura en el comprobante." };
  if (d.fecha > hoyAR()) return { ok: false, error: "La fecha del comprobante no puede ser futura." };
  if (despachoInvalido(d.fecha, p.fecha)) return { ok: false, error: `${DESPACHO_ANTES} Revisá la fecha del pedido o si el comprobante es de otra compra.` };

  const reg = await registrarDocumento({ proveedorId: p.proveedor_id, path: archivo.path, nombre: `Despacho pedido ${String(p.numero).padStart(5, "0")} - ${archivo.nombre}`, tipo: "remito", mime: archivo.mime, tamano: archivo.tamano, fecha: d.fecha });
  if (!reg.ok) return { ok: false, error: reg.message ?? "No pudimos registrar el documento." };
  const { data: doc } = await ctx.supabase.from("proveedor_documentos").select("id").eq("storage_path", archivo.path).maybeSingle();
  if (!doc) return { ok: false, error: "No pudimos registrar el documento." };

  const comprobante: ComprobanteDespacho = { ...d, leido: leido ? limpiarDespacho(leido) : null };
  // En un pedido recibido el envío ya no se toca: queda solo la diferencia a la vista.
  const costo = aplicarCosto && d.costo != null && p.estado !== "recibido" ? { envio_proveedor: d.costo } : {};
  const { error } = await ctx.supabase.from("pedidos_compra").update({ despacho_doc_id: doc.id, despacho_comprobante: comprobante as unknown as Json, ...(p.estado === "en_camino" || p.estado === "recibido" ? { fecha_despacho: d.fecha } : {}), ...costo }).eq("id", p.id);
  if (error) {
    // Sin pedido que lo use, no queda un renglón apuntando a un archivo que el navegador va a borrar.
    await ctx.supabase.from("proveedor_documentos").delete().eq("id", doc.id);
    return { ok: false, error: "No pudimos guardar el comprobante en el pedido." };
  }
  refrescar(p.id);
  return { ok: true };
}

/** Si se subió el papel equivocado. La fecha queda como estaba y vuelve a poder corregirse a mano. */
export async function quitarComprobante(pedidoId: string): Promise<Res> {
  const { ctx, p } = await pedidoDe(pedidoId);
  if (!ctx.puedeEscribir) return SOLO_VER;
  if (!p) return { ok: false, error: "El pedido no existe." };
  const { error } = await ctx.supabase.from("pedidos_compra").update({ despacho_doc_id: null, despacho_comprobante: null }).eq("id", p.id);
  if (error) return { ok: false, error: "No pudimos quitar el comprobante." };
  refrescar(p.id);
  return { ok: true };
}
