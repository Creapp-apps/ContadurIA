import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ListoSignal } from "@/components/brand/bienvenida";
import { EmpresaForm } from "./form";

async function Gate() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { count } = await supabase.from("memberships").select("*", { count: "exact", head: true }).eq("user_id", user.id);
  if (count) redirect("/");
  return (
    <div className="w-full max-w-md rounded-card bg-white p-8">
      <ListoSignal />
      <h1 className="mb-1 text-2xl font-semibold">Creá tu empresa</h1>
      <p className="mb-6 text-ink-60">Todos los datos (proveedores, pedidos, costos) quedan separados por empresa.</p>
      <EmpresaForm />
    </div>
  );
}

export default function Onboarding() {
  return (
    <main className="grid h-full place-items-center bg-wash p-6">
      <Suspense fallback={<div className="text-ink-40">Cargando…</div>}><Gate /></Suspense>
    </main>
  );
}
