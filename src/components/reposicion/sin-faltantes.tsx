"use client";
// El ícono es un componente: no puede viajar desde la página, que corre en el servidor.
import { PackageCheck } from "lucide-react";
import { Empty } from "@/components/ui/page";

export function SinFaltantes() {
  return <Empty icon={PackageCheck} title="No hay nada para reponer" text="Cuando un producto baje de su stock mínimo, aparece acá. El mínimo se carga en cada producto, desde Stock." />;
}
