import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { Bienvenida } from "@/components/brand/bienvenida";
import { ConfirmarHost } from "@/components/ui/confirmar";
import { VisorHost } from "@/components/comprobantes/visor";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "ContadurIA",
  description: "Gestión contable interna: proveedores, impuestos, stock y costo real de producción.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-AR" className={`${inter.variable} h-full antialiased`}>
      <body className="h-full">{children}<Bienvenida /><ConfirmarHost /><VisorHost /></body>
    </html>
  );
}
