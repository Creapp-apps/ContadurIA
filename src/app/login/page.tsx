import { Logo } from "@/components/brand/logo";
import { LoginForm } from "./login-form";

export default function Login() {
  return (
    <main className="grid h-full place-items-center bg-wash p-6">
      <div className="w-full max-w-md rounded-card bg-white p-8">
        <Logo width={200} className="mb-8" />
        <h1 className="mb-1 text-2xl font-semibold">Es hora de ordenar tus números</h1>
        <p className="mb-6 text-ink-60">Proveedores, impuestos, stock y costo real de producción en un solo lugar.</p>
        <LoginForm />
      </div>
    </main>
  );
}
