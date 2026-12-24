import { Suspense } from "react";
import { Splash } from "@/components/brand/splash";
import { Cargando } from "@/components/shell/cargando";
import { NavShell } from "@/components/shell/nav-shell";
import { getContext } from "@/lib/auth";

async function Shell({ children }: { children: React.ReactNode }) {
  const ctx = await getContext();
  return (
    <NavShell empresa={ctx.orgNombre} email={ctx.user.email ?? ""}>{children}</NavShell>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
    <Splash />
    <Suspense fallback={<div className="relative h-full"><Cargando /></div>}>
      <Shell>{children}</Shell>
    </Suspense>
    </>
  );
}
