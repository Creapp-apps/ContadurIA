"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getContext } from "@/lib/auth";

export type Res = { ok: true } | { ok: false; error: string; campo?: string };

const num = (msg: string, min = 0) => z.number({ error: msg }).min(min, msg);
const producto = z.object({
  id: z.string().nullable(),
  sku: z.string().trim().min(1, "El SKU es obligatorio."),
  nombre: z.string().trim().min(1, "El nombre es obligatorio."),
  color: z.string().trim(),
  tipo: z.enum(["materia_prima", "insumo", "producto_terminado"]),
  unidad: z.string().trim().min(1, "Indicá la unidad."),
  costo_actual: num("El costo debe ser un número mayor o igual a cero."),
  precio_venta: num("El precio de venta debe ser un número mayor o igual a cero.").nullable(),
  stock_minimo: num("El stock mínimo debe ser mayor o igual a cero."),
  stock_inicial: z.number().min(0).nullable(),
  activo: z.boolean(),
});

export async function guardarProducto(payload: unknown): Promise<Res> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return { ok: false, error: "Tu rol solo permite ver los datos." };
  const p = producto.safeParse(payload);
  if (!p.success) return { ok: false, error: p.error.issues[0].message, campo: String(p.error.issues[0].path[0]) };
  const { id, stock_inicial, color, ...resto } = p.data;
  const fila = { ...resto, color: color || null };
  if (id) {
    const { error } = await ctx.supabase.from("productos").update(fila).eq("id", id);
    if (error) return { ok: false, error: "No pudimos guardar el producto." };
  } else {
    const { data, error } = await ctx.supabase.from("productos").insert({ ...fila, org_id: ctx.orgId }).select("id").single();
    if (error) return { ok: false, error: error.code === "23505" ? "Ya existe un producto con ese SKU." : "No pudimos crear el producto.", campo: error.code === "23505" ? "sku" : undefined };
    if (stock_inicial && stock_inicial > 0) {
      await ctx.supabase.from("movimientos_stock").insert({ org_id: ctx.orgId, producto_id: data.id, tipo: "ajuste", cantidad: stock_inicial, costo_unitario: fila.costo_actual, nota: "Stock inicial" });
    }
  }
  revalidatePath("/stock"); revalidatePath("/costos");
  return { ok: true };
}

export async function ajustarStock(productoId: string, cantidad: number, nota: string): Promise<Res> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return { ok: false, error: "Tu rol solo permite ver los datos." };
  if (!Number.isFinite(cantidad) || cantidad === 0) return { ok: false, error: "Ingresá una cantidad distinta de cero (negativa para restar)." };
  const { data: pr } = await ctx.supabase.from("productos").select("costo_actual").eq("id", productoId).maybeSingle();
  const { error } = await ctx.supabase.from("movimientos_stock").insert({
    org_id: ctx.orgId, producto_id: productoId, tipo: "ajuste", cantidad, costo_unitario: pr ? Number(pr.costo_actual) : null, nota: nota.trim() || "Ajuste manual",
  });
  if (error) return { ok: false, error: "No pudimos registrar el ajuste." };
  revalidatePath("/stock");
  return { ok: true };
}
