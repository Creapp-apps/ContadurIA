import { Suspense } from "react";
import { Splash } from "@/components/brand/splash";
import { Sidebar } from "@/components/shell/sidebar";
import { getContext } from "@/lib/auth";

async function Shell({ children }: { children: React.ReactNode }) {
  const ctx = await getContext();
  return (
    <div className="flex h-full">
      <Sidebar empresa={ctx.orgNombre} email={ctx.user.email ?? ""} />
      {children}
    </div>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
    <Splash />
    <Suspense fallback={<div className="grid h-full place-items-center text-ink-40">Cargando…</div>}>
      <Shell>{children}</Shell>
    </Suspense>
    </>
  );
}
