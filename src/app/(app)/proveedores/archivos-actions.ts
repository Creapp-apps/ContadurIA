"use server";
import { randomUUID } from "node:crypto";
import { getContext } from "@/lib/auth";
import { TIPOS_DOCUMENTO } from "@/lib/documentos";

export type Precio = { id: string; codigo: string | null; colores: string[]; producto: string; unidad: string | null; precio: number; origen: string | null; created_at: string };
export type Documento = { id: string; nombre: string; tipo: string; mime: string | null; tamano: number; fecha_documento: string; controlado: boolean; created_at: string };
export type Resultado = { ok: boolean; message?: string };

const BUCKET = "proveedores-docs";
const sinPermiso: Resultado = { ok: false, message: "Tu rol solo permite ver los datos." };

// ─────────── Lista de precios ───────────
export async function listarPrecios(proveedorId: string): Promise<Precio[]> {
  const ctx = await getContext();
  const { data } = await ctx.supabase.from("proveedor_precios").select("id, codigo, colores, producto, unidad, precio, origen, created_at")
    .eq("proveedor_id", proveedorId).order("producto").limit(2000);
  return (data ?? []) as Precio[];
}

export async function guardarPrecios(proveedorId: string, filas: { codigo?: string | null; colores?: string[]; producto: string; unidad: string | null; precio: number; origen?: string | null }[]): Promise<Resultado & { guardados?: number }> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return sinPermiso;
  const validas = filas
    .map((f) => ({ colores: [...new Set((f.colores ?? []).map((c) => String(c).trim().slice(0, 30)).filter(Boolean))].slice(0, 20), codigo: f.codigo?.trim() ? f.codigo.trim().slice(0, 40) : null, producto: String(f.producto ?? "").trim().slice(0, 200), unidad: f.unidad?.trim() ? f.unidad.trim().slice(0, 60) : null, precio: Number(f.precio), origen: f.origen?.slice(0, 200) || null }))
    .filter((f) => f.producto && Number.isFinite(f.precio) && f.precio >= 0);
  if (!validas.length) return { ok: false, message: "No hay productos válidos para guardar." };
  const { error } = await ctx.supabase.from("proveedor_precios").insert(validas.map((f) => ({ ...f, org_id: ctx.orgId, proveedor_id: proveedorId })));
  if (error) return { ok: false, message: "No pudimos guardar la lista. Probá de nuevo." };
  return { ok: true, guardados: validas.length };
}

export async function eliminarPrecio(id: string): Promise<Resultado> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return sinPermiso;
  const { error } = await ctx.supabase.from("proveedor_precios").delete().eq("id", id);
  return error ? { ok: false, message: "No pudimos eliminar el producto." } : { ok: true };
}

// ─────────── Documentos ───────────
export async function listarDocumentos(proveedorId: string): Promise<Documento[]> {
  const ctx = await getContext();
  const { data } = await ctx.supabase.from("proveedor_documentos").select("id, nombre, tipo, mime, tamano, fecha_documento, controlado, created_at")
    .eq("proveedor_id", proveedorId).order("created_at", { ascending: false }).limit(500);
  return (data ?? []) as Documento[];
}

/** Ruta donde el navegador sube el archivo (directo a Storage, con la sesión del usuario). */
export async function prepararSubida(proveedorId: string, nombre: string): Promise<{ ok: boolean; path?: string; message?: string }> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return sinPermiso;
  const limpio = nombre.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w.\-]+/g, "_").slice(-80);
  return { ok: true, path: `${ctx.orgId}/${proveedorId}/${randomUUID()}-${limpio}` };
}

export async function registrarDocumento(d: { proveedorId: string; path: string; nombre: string; tipo: string; mime: string; tamano: number; fecha: string }): Promise<Resultado> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return sinPermiso;
  if (!d.path.startsWith(`${ctx.orgId}/${d.proveedorId}/`)) return { ok: false, message: "Ruta de archivo inválida." };
  const tipo = TIPOS_DOCUMENTO.some(([k]) => k === d.tipo) ? d.tipo : "otro";
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(d.fecha) ? d.fecha : new Date().toISOString().slice(0, 10);
  const { error } = await ctx.supabase.from("proveedor_documentos").insert({
    org_id: ctx.orgId, proveedor_id: d.proveedorId, nombre: d.nombre.slice(0, 200), tipo, storage_path: d.path, mime: d.mime || null, tamano: d.tamano, fecha_documento: fecha, created_by: ctx.user.id,
  });
  return error ? { ok: false, message: "No pudimos registrar el documento." } : { ok: true };
}

export async function urlDocumento(id: string): Promise<{ ok: boolean; url?: string; message?: string }> {
  const ctx = await getContext();
  const { data: doc } = await ctx.supabase.from("proveedor_documentos").select("storage_path").eq("id", id).maybeSingle();
  if (!doc) return { ok: false, message: "El documento no existe." };
  const { data, error } = await ctx.supabase.storage.from(BUCKET).createSignedUrl(doc.storage_path, 120);
  return error || !data ? { ok: false, message: "No pudimos abrir el documento." } : { ok: true, url: data.signedUrl };
}

export async function cambiarCategoria(id: string, tipo: string): Promise<Resultado> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return sinPermiso;
  if (!TIPOS_DOCUMENTO.some(([k]) => k === tipo)) return { ok: false, message: "Categoría inválida." };
  const { error } = await ctx.supabase.from("proveedor_documentos").update({ tipo }).eq("id", id);
  return error ? { ok: false, message: "No pudimos cambiar la categoría." } : { ok: true };
}

export async function marcarControlado(id: string, controlado: boolean): Promise<Resultado> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return sinPermiso;
  const { error } = await ctx.supabase.from("proveedor_documentos").update({ controlado }).eq("id", id);
  return error ? { ok: false, message: "No pudimos actualizar el documento." } : { ok: true };
}

export async function eliminarDocumento(id: string): Promise<Resultado> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return sinPermiso;
  const { data: doc } = await ctx.supabase.from("proveedor_documentos").select("storage_path").eq("id", id).maybeSingle();
  if (!doc) return { ok: true };
  const { error } = await ctx.supabase.from("proveedor_documentos").delete().eq("id", id);
  if (error) return { ok: false, message: "No pudimos eliminar el documento." };
  await ctx.supabase.storage.from(BUCKET).remove([doc.storage_path]);
  return { ok: true };
}
