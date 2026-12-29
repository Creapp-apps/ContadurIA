"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Res } from "@/app/(app)/control/actions";
import { getContext } from "@/lib/auth";

export async function anotarReclamo(id: string, texto: string): Promise<Res> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return { ok: false, error: "Tu rol solo permite ver los datos." };
  const p = z.tuple([z.uuid(), z.string().trim().min(1).max(500)]).safeParse([id, texto]);
  if (!p.success) return { ok: false, error: "Escribí una nota de hasta 500 caracteres." };
  const { error } = await ctx.supabase.from("reclamo_notas").insert({ org_id: ctx.orgId, control_id: p.data[0], texto: p.data[1] });
  if (error) return { ok: false, error: "No pudimos guardar la nota." };
  revalidatePath("/reclamos");
  return { ok: true };
}
