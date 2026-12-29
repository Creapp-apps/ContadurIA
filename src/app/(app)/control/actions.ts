"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getContext } from "@/lib/auth";

export type Res = { ok: true } | { ok: false; error: string };
const refrescar = () => { revalidatePath("/control"); revalidatePath("/reclamos"); revalidatePath("/informes"); revalidatePath("/stock"); revalidatePath("/costos"); revalidatePath("/pipeline"); revalidatePath("/"); };
const fallo = (m: string, base: string): Res => ({ ok: false, error: m.length < 140 ? m : base });

export async function controlarItem(id: string, aprobadas: number, motivo: string): Promise<Res> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return { ok: false, error: "Tu rol solo permite ver los datos." };
  const p = z.tuple([z.uuid(), z.number().min(0), z.string().max(300)]).safeParse([id, aprobadas, motivo]);
  if (!p.success) return { ok: false, error: "Revisá la cantidad y el motivo." };
  const { error } = await ctx.supabase.rpc("controlar_item", { p_control: id, p_aprobadas: aprobadas, p_motivo: motivo });
  if (error) return fallo(error.message, "No pudimos guardar el control.");
  refrescar();
  return { ok: true };
}

export async function resolverReclamo(id: string, resultado: "repuesto" | "reintegrado" | "perdida", nota: string): Promise<Res> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return { ok: false, error: "Tu rol solo permite ver los datos." };
  if (!z.uuid().safeParse(id).success || !["repuesto", "reintegrado", "perdida"].includes(resultado)) return { ok: false, error: "Reclamo inválido." };
  const { error } = await ctx.supabase.rpc("resolver_reclamo", { p_control: id, p_resultado: resultado, p_nota: nota });
  if (error) return fallo(error.message, "No pudimos cerrar el reclamo.");
  refrescar();
  return { ok: true };
}

export async function editarReclamo(id: string, rechazadas: number, motivo: string): Promise<Res> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return { ok: false, error: "Tu rol solo permite ver los datos." };
  if (!z.tuple([z.uuid(), z.number().min(0), z.string().max(300)]).safeParse([id, rechazadas, motivo]).success) return { ok: false, error: "Revisá la cantidad y el detalle." };
  const { error } = await ctx.supabase.rpc("editar_reclamo", { p_control: id, p_rechazadas: rechazadas, p_motivo: motivo });
  if (error) return fallo(error.message, "No pudimos corregir el reclamo.");
  refrescar();
  return { ok: true };
}
