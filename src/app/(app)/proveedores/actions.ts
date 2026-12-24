"use server";
import { revalidatePath } from "next/cache";
import { getContext } from "@/lib/auth";
import { proveedorSchema } from "@/lib/proveedor-schema";

export type FormState = { ok?: boolean; errors?: Record<string, string>; message?: string };

const CAMPOS = Object.keys(proveedorSchema.shape);

export async function guardarProveedor(_: FormState, fd: FormData): Promise<FormState> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return { message: "Tu rol solo permite ver los datos." };

  const raw = Object.fromEntries(CAMPOS.map((k) => [k, String(fd.get(k) ?? "")]));
  const parsed = proveedorSchema.safeParse(raw);
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const i of parsed.error.issues) errors[String(i.path[0])] ??= i.message;
    return { errors, message: "Revisá los campos marcados." };
  }

  const id = String(fd.get("id") ?? "");
  const { error } = id
    ? await ctx.supabase.from("proveedores").update(parsed.data).eq("id", id)
    : await ctx.supabase.from("proveedores").insert({ ...parsed.data, org_id: ctx.orgId });
  if (error) return { message: "No pudimos guardar el proveedor. Probá de nuevo." };

  revalidatePath("/proveedores");
  return { ok: true };
}

export async function cambiarEstado(id: string, estado: "activo" | "inactivo") {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return;
  await ctx.supabase.from("proveedores").update({ estado }).eq("id", id);
  revalidatePath("/proveedores");
}
