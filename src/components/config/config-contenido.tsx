"use client";
import { usePathname } from "next/navigation";

/** Cada subsección de Configuración se despliega con rebote al entrar, igual que las pantallas principales. */
export function ConfigContenido({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return <div key={pathname} className="despliega flex min-w-0 flex-1 flex-col gap-4">{children}</div>;
}
