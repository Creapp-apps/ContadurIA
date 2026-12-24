import { Suspense } from "react";
import { Logo } from "@/components/brand/logo";
import { LoginForm } from "./login-form";

async function Formulario({ params }: { params: Promise<{ next?: string }> }) {
  const { next } = await params;
  return <LoginForm next={next} />;
}

export default function Login({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  return (
    <main className="grid h-full place-items-center bg-wash p-6">
      <div className="w-full max-w-md rounded-card bg-white p-8">
        <Logo width={200} className="mb-8" />
        <h1 className="mb-1 text-2xl font-semibold">Es hora de ordenar tus números</h1>
        <p className="mb-6 text-ink-60">Proveedores, impuestos, stock y costo real de producción en un solo lugar.</p>
        <Suspense fallback={<LoginForm />}><Formulario params={searchParams} /></Suspense>
      </div>
    </main>
  );
}
