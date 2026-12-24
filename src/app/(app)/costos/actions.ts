"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getContext } from "@/lib/auth";

export type Res = { ok: true } | { ok: false; error: string };

const receta = z.object({
  id: z.string().nullable(),
  producto_id: z.uuid("Elegí el producto terminado."),
  nombre: z.string().trim().min(1, "Poné un nombre a la receta."),
  activa: z.boolean(),
  items: z.array(z.object({
    insumo_id: z.uuid("Elegí el insumo de cada línea."),
    cantidad_por_unidad: z.number({ error: "La cantidad debe ser un número." }).positive("La cantidad de cada insumo debe ser mayor a cero."),
    merma_pct: z.number({ error: "La merma debe ser un número." }).min(0, "La merma no puede ser negativa.").max(100, "La merma no puede superar el 100%."),
  })).min(1, "Agregá al menos un insumo."),
  costos: z.array(z.object({
    tipo: z.enum(["mano_de_obra", "indirecto", "flete", "otro"]),
    descripcion: z.string(),
    monto_por_unidad: z.number({ error: "El monto debe ser un número." }).min(0, "El monto no puede ser negativo."),
  })),
});

export async function guardarReceta(payload: unknown): Promise<Res> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return { ok: false, error: "Tu rol solo permite ver los datos." };
  const p = receta.safeParse(payload);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const { id, ...data } = p.data;
  const { error } = await ctx.supabase.rpc("guardar_receta", { p_id: (id ?? null) as unknown as string, p_data: { ...data, org_id: ctx.orgId } });
  if (error) return { ok: false, error: error.message.length < 140 ? error.message : "No pudimos guardar la receta." };
  revalidatePath("/costos");
  return { ok: true };
}

export async function producir(recetaId: string, cantidad: number): Promise<Res> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return { ok: false, error: "Tu rol solo permite ver los datos." };
  const { error } = await ctx.supabase.rpc("producir", { p_receta: recetaId, p_cantidad: cantidad });
  if (error) return { ok: false, error: error.message.replace(/^.*?:\s*/, "").slice(0, 220) };
  revalidatePath("/costos"); revalidatePath("/stock");
  return { ok: true };
}
