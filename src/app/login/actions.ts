"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

/** Destino seguro tras ingresar: solo la pantalla de autorización MCP; cualquier otra cosa va al inicio. */
function destino(fd: FormData, porDefecto: string) {
  const n = String(fd.get("next") ?? "");
  return n.startsWith("/mcp/autorizar?") && !n.includes("//") && n.length < 2000 ? n : porDefecto;
}

export type AuthState = { error?: string; destino?: string; nombre?: string; empresa?: string } | undefined;

const credenciales = z.object({
  email: z.email("Ingresá un email válido."),
  password: z.string().min(8, "La contraseña debe tener al menos 8 caracteres."),
});

export async function ingresar(_: AuthState, fd: FormData): Promise<AuthState> {
  const p = credenciales.safeParse({ email: fd.get("email"), password: fd.get("password") });
  if (!p.success) return { error: p.error.issues[0].message };
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword(p.data);
  if (error) return { error: "Email o contraseña incorrectos." };
  // La pantalla de bienvenida necesita el nombre y la empresa; la navegación la hace el cliente al terminar la animación.
  const { data: m } = await supabase.from("memberships").select("organizations(nombre)").eq("user_id", data.user.id).order("created_at").limit(1).maybeSingle();
  const nombre = String(data.user.user_metadata?.full_name ?? "").trim();
  return { destino: destino(fd, "/"), nombre: nombre || undefined, empresa: m?.organizations?.nombre ?? undefined };
}

export async function crearCuenta(_: AuthState, fd: FormData): Promise<AuthState> {
  const p = credenciales.safeParse({ email: fd.get("email"), password: fd.get("password") });
  if (!p.success) return { error: p.error.issues[0].message };
  const nombre = String(fd.get("nombre") ?? "").trim();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({ ...p.data, options: { data: { full_name: nombre } } });
  if (error) return { error: error.message.includes("registered") ? "Ese email ya tiene una cuenta." : "No pudimos crear la cuenta. Probá de nuevo." };
  if (!data.session) return { error: "Revisá tu email para confirmar la cuenta." };
  return { destino: destino(fd, "/onboarding"), nombre: nombre || undefined };
}

export async function salir() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
