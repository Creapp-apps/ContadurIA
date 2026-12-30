"use server";
import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import { getContext } from "@/lib/auth";
import { TIPOS_DOCUMENTO } from "@/lib/documentos";
import { cambiaIva, reglaIva, REGLA_SIN_DATOS, type ReglaIva } from "@/lib/iva";

export type Precio = { id: string; codigo: string | null; colores: string[]; producto: string; unidad: string | null; precio: number; precio_venta_sugerido: number | null; incluye_iva: boolean | null; iva_alicuota: number | null; origen: string | null; created_at: string };
export type Documento = { id: string; nombre: string; tipo: string; mime: string | null; tamano: number; fecha_documento: string; controlado: boolean; comprobante_id: string | null; created_at: string };
export type Resultado = { ok: boolean; message?: string };

const BUCKET = "proveedores-docs";
const sinPermiso: Resultado = { ok: false, message: "Tu rol solo permite ver los datos." };

// ─────────── Lista de precios ───────────
export async function listarPrecios(proveedorId: string): Promise<Precio[]> {
  const ctx = await getContext();
  const { data } = await ctx.supabase.from("proveedor_precios").select("id, codigo, colores, producto, unidad, precio, precio_venta_sugerido, incluye_iva, iva_alicuota, origen, created_at")
    .eq("proveedor_id", proveedorId).order("producto").limit(2000);
  return (data ?? []) as Precio[];
}

type FilaCarga = { id: string | null; renombrar?: boolean; codigo?: string | null; colores?: string[]; producto: string; unidad: string | null; precio: number; precio_venta_sugerido?: number | null; incluye_iva: boolean | null; iva_alicuota: number | null; origen?: string | null };
export type ResultadoCarga = Resultado & { nuevos?: number; actualizados?: number; sinCambios?: number; sinPermiso?: number };

/** Con `id` actualiza ese producto; sin `id` lo agrega. Lo que no viene en la carga no se toca. */
export async function guardarPrecios(proveedorId: string, filas: FilaCarga[]): Promise<ResultadoCarga> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return sinPermiso;
  const validas = filas
    .map((f) => ({ id: f.id, renombrar: !!f.renombrar, colores: [...new Set((f.colores ?? []).map((c) => String(c).trim().slice(0, 30)).filter(Boolean))].slice(0, 20), codigo: f.codigo?.trim() ? f.codigo.trim().slice(0, 40) : null, producto: String(f.producto ?? "").trim().slice(0, 200), unidad: f.unidad?.trim() ? f.unidad.trim().slice(0, 60) : null, precio: Math.round(Number(f.precio) * 100) / 100, precio_venta_sugerido: Number(f.precio_venta_sugerido) > 0 ? Math.round(Number(f.precio_venta_sugerido) * 100) / 100 : null, ...limpiarIva(f), origen: f.origen?.slice(0, 200) || null }))
    .filter((f) => f.producto && Number.isFinite(f.precio) && f.precio >= 0);
  if (!validas.length) return { ok: false, message: "No hay productos válidos para guardar." };

  const ids = validas.flatMap((f) => (f.id ? [f.id] : []));
  const actuales = new Map<string, Precio>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await ctx.supabase.from("proveedor_precios").select("id, codigo, colores, producto, unidad, precio, precio_venta_sugerido, incluye_iva, iva_alicuota, origen, created_at")
      .eq("proveedor_id", proveedorId).in("id", ids.slice(i, i + 200));
    if (error) return { ok: false, message: "No pudimos leer la lista actual. Probá de nuevo." };
    data.forEach((p) => actuales.set(p.id, p as Precio));
  }
  if (ids.some((id) => !actuales.has(id))) return { ok: false, message: "La lista cambió mientras la revisabas. Volvé a subir el archivo." };

  const { regla } = await contextoPrecios(proveedorId);
  let actualizados = 0, sinCambios = 0, bloqueados = 0;
  const altas = [];
  for (const { id, renombrar, ...f } of validas) {
    if (!id) { altas.push({ ...f, org_id: ctx.orgId, proveedor_id: proveedorId }); continue; }
    const antes = actuales.get(id)!;
    // Un dato que la carga no trae no borra el que ya estaba.
    const cambios: Partial<typeof f> = {};
    if (f.precio !== Number(antes.precio)) cambios.precio = f.precio;
    if (cambiaIva(antes, f, regla)) Object.assign(cambios, { incluye_iva: f.incluye_iva, iva_alicuota: f.iva_alicuota });
    if (f.precio_venta_sugerido != null && f.precio_venta_sugerido !== Number(antes.precio_venta_sugerido)) cambios.precio_venta_sugerido = f.precio_venta_sugerido;
    if (f.codigo && f.codigo !== antes.codigo) cambios.codigo = f.codigo;
    if (f.unidad && f.unidad !== antes.unidad) cambios.unidad = f.unidad;
    if (f.colores.length && f.colores.join("|") !== antes.colores.join("|")) cambios.colores = f.colores;
    if (renombrar && f.producto !== antes.producto) cambios.producto = f.producto;
    if (!Object.keys(cambios).length) { sinCambios++; continue; }
    if (!ctx.esAdmin) { bloqueados++; continue; }
    const { data, error } = await ctx.supabase.from("proveedor_precios").update(cambios).eq("id", id).eq("proveedor_id", proveedorId).select("id");
    if (error || !data.length) return { ok: false, message: `Se actualizaron ${actualizados} productos y falló el resto. Volvé a subir el archivo: lo ya guardado figura «Sin cambios».` };
    actualizados++;
  }
  if (altas.length) {
    const { error } = await ctx.supabase.from("proveedor_precios").insert(altas);
    if (error) return { ok: false, message: `Se actualizaron ${actualizados} productos, pero no pudimos agregar los nuevos.` };
  }
  revalidatePath("/proveedores");
  return { ok: true, nuevos: altas.length, actualizados, sinCambios, sinPermiso: bloqueados };
}

export async function eliminarPrecio(id: string): Promise<Resultado> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return sinPermiso;
  const { error } = await ctx.supabase.from("proveedor_precios").delete().eq("id", id);
  if (error) return { ok: false, message: "No pudimos eliminar el producto." };
  revalidatePath("/proveedores");
  return { ok: true };
}

/** Vacía la lista del proveedor para cargar una nueva. Los pedidos y el historial de cambios no se tocan. */
export async function eliminarListaPrecios(proveedorId: string): Promise<Resultado> {
  const ctx = await getContext();
  if (!ctx.esAdmin) return { ok: false, message: "Solo un administrador puede eliminar la lista completa." };
  const { error } = await ctx.supabase.from("proveedor_precios").delete().eq("proveedor_id", proveedorId);
  if (error) return { ok: false, message: "No pudimos eliminar la lista." };
  revalidatePath("/proveedores");
  return { ok: true };
}

/** Borrado en lote de productos elegidos de la lista de un proveedor. */
export async function eliminarPrecios(proveedorId: string, ids: string[]): Promise<Resultado> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return sinPermiso;
  // De a tandas: los ids viajan en la dirección de la consulta y una lista larga no entra.
  for (let i = 0; i < ids.length; i += 100) {
    const { error } = await ctx.supabase.from("proveedor_precios").delete().eq("proveedor_id", proveedorId).in("id", ids.slice(i, i + 100));
    if (error) return { ok: false, message: "No pudimos eliminar los productos elegidos." };
  }
  revalidatePath("/proveedores");
  return { ok: true };
}

export async function contextoPrecios(proveedorId: string): Promise<{ admin: boolean; regla: ReglaIva; descuentos: string | null }> {
  const ctx = await getContext();
  const { data } = await ctx.supabase.from("proveedores").select("condicion_iva, campos_extra, emite, descuentos").eq("id", proveedorId).maybeSingle();
  return { admin: ctx.esAdmin, regla: data ? reglaIva(data) : REGLA_SIN_DATOS, descuentos: data?.descuentos ?? null };
}

const limpiarIva = (f: { incluye_iva: boolean | null; iva_alicuota: number | null }) => ({
  incluye_iva: typeof f.incluye_iva === "boolean" ? f.incluye_iva : null,
  iva_alicuota: f.iva_alicuota != null && f.iva_alicuota >= 0 && f.iva_alicuota <= 100 ? f.iva_alicuota : null,
});

/** Confirma de una vez si toda la lista incluye IVA. Con `todos`, también corrige los que decían lo contrario. */
export async function marcarIvaLista(proveedorId: string, incluye_iva: boolean, iva_alicuota: number | null, todos = false): Promise<Resultado> {
  const ctx = await getContext();
  if (!ctx.esAdmin) return soloAdmin;
  const { error } = await ctx.supabase.from("proveedor_precios").update(limpiarIva({ incluye_iva, iva_alicuota })).eq("proveedor_id", proveedorId).or(todos ? `incluye_iva.is.null,incluye_iva.neq.${incluye_iva === true}` : "incluye_iva.is.null");
  return error ? { ok: false, message: "No pudimos actualizar la lista." } : { ok: true };
}

/** Escala de descuentos del proveedor. Lo detectado en una lista lo guarda quien la carga; corregirlo o borrarlo, un administrador. */
export async function guardarDescuentos(proveedorId: string, texto: string, detectado = false): Promise<Resultado> {
  const ctx = await getContext();
  if (detectado ? !ctx.puedeEscribir : !ctx.esAdmin) return detectado ? sinPermiso : { ok: false, message: "Solo un administrador puede cambiar los descuentos." };
  const { error } = await ctx.supabase.from("proveedores").update({ descuentos: String(texto).trim().slice(0, 1000) || null }).eq("id", proveedorId);
  return error ? { ok: false, message: "No pudimos guardar los descuentos." } : { ok: true };
}

const soloAdmin: Resultado = { ok: false, message: "Solo un administrador puede cargar o cambiar precios a mano." };

/** Alta (sin id) o edición manual de un producto de la lista. El historial lo registra la base. */
export async function guardarPrecioManual(proveedorId: string, fila: { id?: string; codigo: string; producto: string; unidad: string; precio: number; incluye_iva: boolean | null; iva_alicuota: number | null }): Promise<Resultado> {
  const ctx = await getContext();
  if (!ctx.esAdmin) return soloAdmin;
  const datos = { codigo: fila.codigo.trim().slice(0, 40) || null, producto: fila.producto.trim().slice(0, 200), unidad: fila.unidad.trim().slice(0, 60) || null, precio: Math.round(fila.precio * 100) / 100, ...limpiarIva(fila) };
  if (!datos.producto) return { ok: false, message: "Falta el nombre del producto." };
  if (!Number.isFinite(datos.precio) || datos.precio < 0) return { ok: false, message: "Ingresá un precio válido." };
  const { data, error } = fila.id
    ? await ctx.supabase.from("proveedor_precios").update(datos).eq("id", fila.id).eq("proveedor_id", proveedorId).select("id")
    : await ctx.supabase.from("proveedor_precios").insert({ ...datos, org_id: ctx.orgId, proveedor_id: proveedorId }).select("id");
  if (error || !data?.length) return { ok: false, message: "No pudimos guardar el precio." };
  revalidatePath("/proveedores");
  return { ok: true };
}

export type CambioPrecio = { id: string; precio_anterior: number; precio_nuevo: number; usuario_nombre: string | null; created_at: string };

export async function historialPrecio(precioId: string): Promise<CambioPrecio[]> {
  const ctx = await getContext();
  const { data } = await ctx.supabase.from("proveedor_precios_historial").select("id, precio_anterior, precio_nuevo, usuario_nombre, created_at")
    .eq("precio_id", precioId).order("created_at", { ascending: false }).limit(100);
  return (data ?? []) as CambioPrecio[];
}

// ─────────── Documentos ───────────
export async function listarDocumentos(proveedorId: string): Promise<Documento[]> {
  const ctx = await getContext();
  const { data } = await ctx.supabase.from("proveedor_documentos").select("id, nombre, tipo, mime, tamano, fecha_documento, controlado, comprobante_id, created_at")
    .eq("proveedor_id", proveedorId).order("created_at", { ascending: false }).limit(500);
  return (data ?? []) as Documento[];
}

/** Ruta donde el navegador sube el archivo (directo a Storage, con la sesión del usuario). */
export async function prepararSubida(proveedorId: string, nombre: string, carpeta?: string): Promise<{ ok: boolean; path?: string; message?: string }> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return sinPermiso;
  const limpio = nombre.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\w.\-]+/g, "_").slice(-80);
  return { ok: true, path: `${ctx.orgId}/${proveedorId}/${carpeta && /^(pago|devolucion)-[0-9a-f-]{36}$/.test(carpeta) ? carpeta + "/" : ""}${randomUUID()}-${limpio}` };
}

export async function registrarDocumento(d: { proveedorId: string; path: string; nombre: string; tipo: string; mime: string; tamano: number; fecha: string; comprobanteId?: string }): Promise<Resultado> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return sinPermiso;
  if (!d.path.startsWith(`${ctx.orgId}/${d.proveedorId}/`)) return { ok: false, message: "Ruta de archivo inválida." };
  const tipo = TIPOS_DOCUMENTO.some(([k]) => k === d.tipo) ? d.tipo : "otro";
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(d.fecha) ? d.fecha : new Date().toISOString().slice(0, 10);
  const { error } = await ctx.supabase.from("proveedor_documentos").insert({
    org_id: ctx.orgId, proveedor_id: d.proveedorId, nombre: d.nombre.slice(0, 200), tipo, storage_path: d.path, mime: d.mime || null, tamano: d.tamano, fecha_documento: fecha, created_by: ctx.user.id, comprobante_id: d.comprobanteId ?? null,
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
  if (error?.code === "23503") return { ok: false, message: "Este archivo respalda el despacho de un pedido. Quitalo primero desde el pedido." };
  if (error) return { ok: false, message: "No pudimos eliminar el documento." };
  await ctx.supabase.storage.from(BUCKET).remove([doc.storage_path]);
  return { ok: true };
}
