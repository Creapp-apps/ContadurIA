"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getContext } from "@/lib/auth";

export async function aplicarSaldo(notaId: string): Promise<{ ok: true; aplicado: number } | { ok: false; error: string }> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return { ok: false, error: "Tu rol solo permite ver los datos." };
  if (!z.uuid().safeParse(notaId).success) return { ok: false, error: "Saldo inválido." };
  const { data, error } = await ctx.supabase.rpc("aplicar_nota_credito", { p_nota: notaId });
  if (error) return { ok: false, error: error.message.length < 140 ? error.message : "No pudimos usar el saldo." };
  revalidatePath("/cuentas"); revalidatePath("/pagos"); revalidatePath("/pipeline");
  return { ok: true, aplicado: Number(data) };
}
