import { LoginForm } from "./login-form";

export default function Login() {
  return (
    <main className="grid h-full place-items-center bg-wash p-6">
      <div className="w-full max-w-md rounded-card bg-white p-8">
        <div className="mb-8 flex items-center gap-2 font-semibold">
          <span className="grid size-6 place-items-center rounded-full bg-ink text-xs text-white">C</span>
          Contaduría
        </div>
        <h1 className="mb-1 text-2xl font-semibold">Gestión contable interna</h1>
        <p className="mb-6 text-ink-60">Proveedores, impuestos, stock y costo real de producción en un solo lugar.</p>
        <LoginForm />
      </div>
    </main>
  );
}
