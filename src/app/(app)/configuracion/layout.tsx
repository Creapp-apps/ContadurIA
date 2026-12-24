import { ConfigContenido } from "@/components/config/config-contenido";
import { ConfigNav } from "@/components/config/config-nav";

export default function ConfigLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-w-0 flex-1 flex-col gap-5 overflow-auto p-6">
      <div>
        <h1 className="text-2xl font-semibold leading-8">Configuración</h1>
        <p className="text-ink-40">Todo lo que se puede ajustar de tu empresa y de la app.</p>
      </div>
      <div className="flex flex-col gap-5 md:flex-row md:items-start">
        <ConfigNav />
        <ConfigContenido>{children}</ConfigContenido>
      </div>
    </main>
  );
}
