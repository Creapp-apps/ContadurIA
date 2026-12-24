"use client";
import { AnimatePresence, motion } from "motion/react";
import { ChevronRight, ScrollText } from "lucide-react";
import { useMemo, useState } from "react";
import { Badge, Empty, PageHeader, type Tono } from "@/components/ui/page";
import { cn } from "@/lib/utils";

type Fila = { id: number; fecha: string; autor: string; tabla: string; operacion: string; cambios: Record<string, { de: unknown; a: unknown }> | null; posterior: Record<string, unknown> | null; anterior: Record<string, unknown> | null };
const TABLAS: Record<string, string> = { proveedores: "Proveedor", productos: "Producto", pedidos_compra: "Pedido", pedido_items: "Ítem de pedido", impuestos_pedido: "Impuesto", pagos: "Pago", recetas: "Receta", receta_items: "Insumo de receta", receta_costos: "Costo de receta", ordenes_produccion: "Producción", campos_personalizados: "Campo personalizado" };
const OPS: Record<string, [string, Tono]> = { INSERT: ["Alta", "green"], UPDATE: ["Cambio", "blue"], DELETE: ["Baja", "red"] };
const OCULTOS = new Set(["id", "org_id", "created_at", "updated_at"]);
const val = (v: unknown) => v === null || v === undefined || v === "" ? "—" : typeof v === "object" ? JSON.stringify(v) : String(v);
const cuando = (iso: string) => new Date(iso).toLocaleString("es-AR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

function nombreDe(f: Fila) {
  const r = f.posterior ?? f.anterior ?? {};
  return String(r.nombre ?? r.descripcion ?? (r.numero ? `#${r.numero}` : ""));
}

export function AuditoriaView({ filas }: { filas: Fila[] }) {
  const [tabla, setTabla] = useState("todas");
  const [abierta, setAbierta] = useState<number | null>(null);
  const tablas = useMemo(() => [...new Set(filas.map((f) => f.tabla))], [filas]);
  const visibles = filas.filter((f) => tabla === "todas" || f.tabla === tabla);

  return (
    <>
      <PageHeader title="Auditoría" subtitle="Quién cambió qué y cuándo. No se puede editar ni borrar." />
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-ink-60">{visibles.length} movimientos</span>
        <select aria-label="Filtrar por tipo de registro" value={tabla} onChange={(e) => setTabla(e.target.value)} className="h-10 rounded-lg border border-line bg-white px-3">
          <option value="todas">Todos los registros</option>
          {tablas.map((t) => <option key={t} value={t}>{TABLAS[t] ?? t}</option>)}
        </select>
      </div>
      {filas.length === 0 ? <Empty icon={ScrollText} title="Sin movimientos" text="Cada alta, cambio y baja queda registrada acá." /> : (
        <div className="space-y-1 rounded-card bg-wash p-2">
          {visibles.map((f, i) => {
            const [op, tone] = OPS[f.operacion] ?? [f.operacion, "gray" as Tono];
            const abierto = abierta === f.id;
            const cambios = f.cambios ? Object.entries(f.cambios).filter(([k]) => !OCULTOS.has(k)) : [];
            const campos = Object.entries(f.posterior ?? f.anterior ?? {}).filter(([k, v]) => !OCULTOS.has(k) && v !== null && v !== "");
            return (
              <motion.div key={f.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 14) * 0.025 }} className="overflow-hidden rounded-lg bg-white/60">
                <button onClick={() => setAbierta(abierto ? null : f.id)} aria-expanded={abierto} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-white">
                  <ChevronRight className={cn("size-4 flex-none text-ink-40 transition-transform", abierto && "rotate-90")} />
                  <Badge tone={tone}>{op}</Badge>
                  <span className="font-medium">{TABLAS[f.tabla] ?? f.tabla}</span>
                  <span className="min-w-0 truncate text-ink-60">{nombreDe(f)}</span>
                  {f.operacion === "UPDATE" && cambios.length > 0 && <span className="truncate text-xs text-ink-40">· {cambios.map(([k]) => k.replaceAll("_", " ")).join(", ")}</span>}
                  <span className="ml-auto flex-none text-xs text-ink-40">{f.autor} · {cuando(f.fecha)}</span>
                </button>
                <AnimatePresence initial={false}>
                  {abierto && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                      <dl className="grid grid-cols-[180px_1fr] gap-x-4 gap-y-1 px-12 pb-4 text-sm">
                        {f.operacion === "UPDATE" ? cambios.map(([k, c]) => (<div key={k} className="contents"><dt className="text-ink-40">{k.replaceAll("_", " ")}</dt><dd><span className="text-ink-40 line-through">{val(c.de)}</span> <span className="px-1">→</span> <b className="font-medium">{val(c.a)}</b></dd></div>))
                          : campos.map(([k, v]) => (<div key={k} className="contents"><dt className="text-ink-40">{k.replaceAll("_", " ")}</dt><dd>{val(v)}</dd></div>))}
                      </dl>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            );
          })}
          {visibles.length === 0 && <p className="p-8 text-center text-ink-40">Nada para mostrar con ese filtro.</p>}
        </div>
      )}
    </>
  );
}
