"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getContext } from "@/lib/auth";
import { hoyAR } from "@/lib/fechas";

export type Res = { ok: true } | { ok: false; error: string };
const refrescar = () => { revalidatePath("/control"); revalidatePath("/reclamos"); revalidatePath("/informes"); revalidatePath("/stock"); revalidatePath("/costos"); revalidatePath("/pipeline"); revalidatePath("/"); };
const fallo = (m: string, base: string): Res => ({ ok: false, error: m.length < 140 ? m : base });

export async function controlarItem(id: string, aprobadas: number, motivo: string, fecha: string = hoyAR(), notaFecha = "", reposicion = false): Promise<Res> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return { ok: false, error: "Tu rol solo permite ver los datos." };
  const p = z.tuple([z.uuid(), z.number().min(0), z.string().max(300), z.iso.date().refine((f) => f <= hoyAR()), z.string().max(400)]).safeParse([id, aprobadas, motivo, fecha, notaFecha]);
  if (!p.success) return { ok: false, error: "Revisá la cantidad y el motivo." };
  const { error } = await ctx.supabase.rpc(reposicion === true ? "controlar_reposicion" : "controlar_item", { p_control: id, p_aprobadas: aprobadas, p_motivo: motivo, p_fecha: fecha, p_nota_fecha: notaFecha });
  if (error) return fallo(error.message, "No pudimos guardar el control.");
  refrescar();
  return { ok: true };
}

type Cierre = { destino: "fallado" | "devuelto"; monto: number | null; fecha: string | null; medio: string; envio: number; cantidad?: number };
export async function resolverReclamo(id: string, resultado: "repuesto" | "reintegrado" | "perdida", nota: string, cierre: Cierre): Promise<Res> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return { ok: false, error: "Tu rol solo permite ver los datos." };
  if (!z.uuid().safeParse(id).success || !["repuesto", "reintegrado", "perdida"].includes(resultado)) return { ok: false, error: "Reclamo inválido." };
  const c = z.object({ destino: z.enum(["fallado", "devuelto"]), monto: z.number().positive().nullable(), fecha: z.iso.date().refine((f) => f <= hoyAR()).nullable(), medio: z.string().max(60), envio: z.number().min(0), cantidad: z.number().positive().optional() }).safeParse(cierre);
  if (!c.success || (resultado === "reintegrado" && !c.data.monto)) return { ok: false, error: "Revisá los datos del cierre." };
  const { error } = await ctx.supabase.rpc("resolver_reclamo", { p_control: id, p_resultado: resultado, p_nota: nota, p_destino: c.data.destino,
    p_monto: c.data.monto ?? undefined, p_fecha: c.data.fecha ?? undefined, p_medio: c.data.medio, p_envio: c.data.envio, p_cantidad: c.data.cantidad });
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
