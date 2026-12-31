"use client";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, Check } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { CampoDef, FijoCfg } from "@/lib/campos";
import type { PedidoDesempeno } from "@/lib/desempeno";
import { formatARS } from "@/lib/format";
import { anchoStore } from "@/components/shell/nav-store";
import { cn } from "@/lib/utils";
import { ProveedorForm, type Pestana } from "./proveedor-form";
import type { Fila } from "./proveedores-view";
import { Seguimiento } from "./seguimiento";

const TABS: Pestana[] = ["datos", "comercial", "seguimiento", "precios", "documentos"];

export function ProveedorPagina({ proveedor: p, campos, fijos, pedidos, tab }: { proveedor: Fila; campos: CampoDef[]; fijos: FijoCfg[]; pedidos: PedidoDesempeno[]; tab?: string }) {
  const router = useRouter();
  const [guardado, setGuardado] = useState(false);
  // La ficha tiene mucha información: el menú se achica mientras estás acá, sin cambiar tu preferencia.
  useEffect(() => { anchoStore.forzar("colapsado"); return () => anchoStore.forzar(null); }, []);
  useEffect(() => {
    if (!guardado) return;
    const t = setTimeout(() => setGuardado(false), 3000);
    return () => clearTimeout(t);
  }, [guardado]);
  return (
    <>
      <header className="flex flex-wrap items-center gap-3 px-6 pb-3 pt-5">
        <Link href="/proveedores" aria-label="Volver a proveedores" className="grid size-9 place-items-center rounded-lg transition-transform hover:-translate-x-1 hover:bg-wash"><ArrowLeft className="size-5" /></Link>
        <h1 className="text-2xl font-semibold leading-8">{p.nombre}</h1>
        <span className="text-ink-40 tabular-nums">#{String(p.codigo).padStart(5, "0")}</span>
        <span className={cn("rounded-full px-2 py-0.5 text-xs", p.estado === "activo" ? "bg-snow-green" : "bg-wash")}>{p.estado === "activo" ? "Activo" : "Inactivo"}</span>
        <AnimatePresence>
          {guardado && <motion.span role="status" initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, y: -8 }} transition={{ type: "spring", stiffness: 420, damping: 18 }}
            className="flex items-center gap-1.5 rounded-full bg-[#0ca30c] px-3 py-1 text-sm font-medium text-white"><Check className="size-4" /> Cambios guardados</motion.span>}
        </AnimatePresence>
        <p className="ml-auto text-right text-sm"><span className="text-ink-40">Deuda pendiente </span><b className="font-semibold tabular-nums">{p.deuda > 0 ? formatARS(p.deuda) : "Sin deuda"}</b></p>
      </header>
      <ProveedorForm proveedor={p} campos={campos} fijos={fijos} inicial={TABS.find((t) => t === tab) ?? "seguimiento"}
        seguimiento={<Seguimiento pedidos={pedidos} informado={p.plazo_entrega_dias} />}
        onDone={() => { setGuardado(true); router.refresh(); }} onCancel={() => router.push("/proveedores")} onAbrir={(id) => router.push(`/proveedores/${id}`)} />
    </>
  );
}
