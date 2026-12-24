"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function crearEmpresa(_: { error?: string } | undefined, fd: FormData) {
  const nombre = String(fd.get("nombre") ?? "").trim();
  if (nombre.length < 2) return { error: "Ingresá el nombre de la empresa." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("crear_organizacion", { p_nombre: nombre });
  if (error) return { error: "No pudimos crear la empresa. Probá de nuevo." };
  redirect("/");
}
