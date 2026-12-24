"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

/** Destino seguro tras ingresar: solo la pantalla de autorización MCP; cualquier otra cosa va al inicio. */
function destino(fd: FormData, porDefecto: string) {
  const n = String(fd.get("next") ?? "");
  return n.startsWith("/mcp/autorizar?") && !n.includes("//") && n.length < 2000 ? n : porDefecto;
}

export type AuthState = { error?: string } | undefined;

const credenciales = z.object({
  email: z.email("Ingresá un email válido."),
  password: z.string().min(8, "La contraseña debe tener al menos 8 caracteres."),
});

export async function ingresar(_: AuthState, fd: FormData): Promise<AuthState> {
  const p = credenciales.safeParse({ email: fd.get("email"), password: fd.get("password") });
  if (!p.success) return { error: p.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(p.data);
  if (error) return { error: "Email o contraseña incorrectos." };
  redirect(destino(fd, "/"));
}

export async function crearCuenta(_: AuthState, fd: FormData): Promise<AuthState> {
  const p = credenciales.safeParse({ email: fd.get("email"), password: fd.get("password") });
  if (!p.success) return { error: p.error.issues[0].message };
  const nombre = String(fd.get("nombre") ?? "").trim();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({ ...p.data, options: { data: { full_name: nombre } } });
  if (error) return { error: error.message.includes("registered") ? "Ese email ya tiene una cuenta." : "No pudimos crear la cuenta. Probá de nuevo." };
  if (!data.session) return { error: "Revisá tu email para confirmar la cuenta." };
  redirect(destino(fd, "/onboarding"));
}

export async function salir() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
