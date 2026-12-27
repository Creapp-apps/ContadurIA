import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export const getContext = cache(async () => {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const { data: m } = await supabase
    .from("memberships")
    .select("org_id, rol, organizations(nombre)")
    .eq("user_id", user.id)
    .order("created_at")
    .limit(1)
    .maybeSingle();
  if (!m) redirect("/onboarding");
  return {
    supabase,
    user,
    orgId: m.org_id,
    rol: m.rol,
    orgNombre: m.organizations?.nombre ?? "Mi empresa",
    puedeEscribir: m.rol !== "viewer",
    esAdmin: m.rol === "owner" || m.rol === "admin",
  };
});
