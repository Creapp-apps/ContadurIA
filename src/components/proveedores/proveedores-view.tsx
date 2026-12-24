"use client";
import { AnimatePresence, motion } from "motion/react";
import { Pencil, Plus, Power, Search, Truck, Upload, X } from "lucide-react";
import { useEffect, useMemo, useState, useTransition } from "react";
import { cambiarEstado } from "@/app/(app)/proveedores/actions";
import { formatARS } from "@/lib/format";
import type { Database } from "@/types/database";
import { cn } from "@/lib/utils";
import { Drawer } from "@/components/ui/drawer";
import { Importar } from "./importar";
import { ProveedorForm } from "./proveedor-form";

export type Fila = Database["public"]["Tables"]["proveedores"]["Row"] & { deuda: number; proximo_vencimiento: string | null };
type Filtro = "todos" | "activo" | "inactivo";

const sigla = (n: string) => n.split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");
const fechaCorta = (iso: string) => new Date(iso + "T00:00:00").toLocaleDateString("es-AR", { day: "2-digit", month: "short" });

export type CampoExtra = { clave: string; etiqueta: string; tipo_dato: string; obligatorio: boolean };

export function ProveedoresView({ filas, campos, puedeEscribir }: { filas: Fila[]; campos: CampoExtra[]; puedeEscribir: boolean }) {
  const [q, setQ] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [panel, setPanel] = useState<{ abierto: boolean; proveedor: Fila | null }>({ abierto: false, proveedor: null });
  const [importando, setImportando] = useState(false);
  const [, start] = useTransition();

  const visibles = useMemo(() => {
    const t = q.trim().toLowerCase();
    return filas.filter((f) =>
      (filtro === "todos" || f.estado === filtro) &&
      (!t || [f.nombre, f.nombre_contacto, f.cuit, f.rubro, String(f.codigo)].some((v) => v?.toLowerCase().includes(t))));
  }, [filas, q, filtro]);

  const cerrar = () => setPanel((p) => ({ ...p, abierto: false }));
  useEffect(() => {
    if (!panel.abierto) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && cerrar();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [panel.abierto]);

  const activos = filas.filter((f) => f.estado === "activo").length;
  const deudaTotal = filas.reduce((s, f) => s + f.deuda, 0);

  return (
    <>
      <div className="flex items-center gap-4">
        <div>
          <h1 className="text-2xl font-semibold leading-8">Proveedores</h1>
          <p className="text-ink-40">{filas.length} en total · {activos} activos · deuda {formatARS(deudaTotal)}</p>
        </div>
        {puedeEscribir && (
          <div className="ml-auto flex items-center gap-2">
            <button onClick={() => setImportando(true)} className="flex h-10 items-center gap-2 rounded-lg bg-wash px-4 text-ink-60 transition-colors hover:text-ink">
              <Upload className="size-4" /> Importar
            </button>
            <motion.button whileHover={{ y: -2 }} whileTap={{ scale: 0.97 }} onClick={() => setPanel({ abierto: true, proveedor: null })}
              className="flex h-10 items-center gap-2 rounded-lg bg-ink px-4 font-medium text-white">
              <Plus className="size-4" /> Nuevo proveedor
            </motion.button>
          </div>
        )}
      </div>

      <div className="flex items-center gap-3">
        <div className="relative w-72">
          <Search className="absolute left-3 top-3 size-4 text-ink-40" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre, CUIT o rubro" aria-label="Buscar proveedores"
            className="h-10 w-full rounded-lg bg-wash pl-9 pr-3 outline-none placeholder:text-ink-40 focus:ring-2 focus:ring-ink/20" />
        </div>
        <div className="flex rounded-lg bg-wash p-1">
          {([["todos", "Todos"], ["activo", "Activos"], ["inactivo", "Inactivos"]] as const).map(([v, l]) => (
            <button key={v} onClick={() => setFiltro(v)} className={cn("relative h-8 rounded-md px-3 text-sm transition-colors", filtro === v ? "text-ink" : "text-ink-60")}>
              {filtro === v && <motion.span layoutId="filtro-prov" className="absolute inset-0 rounded-md bg-white shadow-sm" />}
              <span className="relative">{l}</span>
            </button>
          ))}
        </div>
      </div>

      {filas.length === 0 ? (
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="grid flex-1 place-items-center rounded-card bg-wash p-10 text-center">
          <div>
            <Truck className="mx-auto mb-3 size-8 text-ink-40" strokeWidth={1.5} />
            <p className="font-semibold">Todavía no cargaste proveedores</p>
            <p className="mb-4 text-ink-40">Empezá por el primero: el CUIT se valida solo.</p>
            {puedeEscribir && <button onClick={() => setPanel({ abierto: true, proveedor: null })} className="h-10 rounded-lg bg-ink px-4 font-medium text-white">Cargar proveedor</button>}
          </div>
        </motion.div>
      ) : (
        <div className="overflow-x-auto rounded-card bg-wash p-2">
          <table className="w-full min-w-[860px]">
            <thead>
              <tr className="text-left text-xs text-ink-40">
                {["Cód.", "Proveedor", "Contacto", "CUIT", "Pago", "Deuda", "Estado", ""].map((h) => <th key={h} className="px-3 py-2 font-normal">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              <AnimatePresence initial>
                {visibles.map((f, i) => (
                  <motion.tr key={f.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                    transition={{ delay: Math.min(i, 12) * 0.03 }}
                    onClick={() => setPanel({ abierto: true, proveedor: f })}
                    className={cn("cursor-pointer border-t border-line transition-colors hover:bg-black/[.03]", f.estado === "inactivo" && "opacity-55")}>
                    <td className="px-3 py-3 text-ink-40 tabular-nums">{String(f.codigo).padStart(5, "0")}</td>
                    <td className="px-3 py-3">
                      <span className="flex items-center gap-3">
                        <i className="grid size-8 flex-none place-items-center rounded-full bg-snow-violet text-xs font-semibold not-italic">{sigla(f.nombre)}</i>
                        <span><b className="block font-medium">{f.nombre}</b><span className="text-xs text-ink-40">{f.rubro ?? "Sin rubro"}</span></span>
                      </span>
                    </td>
                    <td className="px-3 py-3">{f.nombre_contacto ?? <span className="text-ink-40">—</span>}</td>
                    <td className="whitespace-nowrap px-3 py-3 tabular-nums">{f.cuit ?? <span className="text-ink-40">—</span>}</td>
                    <td className="px-3 py-3">{f.condicion_pago ?? <span className="text-ink-40">—</span>}{f.plazo_pago_dias != null && <span className="text-ink-40"> · {f.plazo_pago_dias} d</span>}</td>
                    <td className="whitespace-nowrap px-3 py-3 tabular-nums">
                      {f.deuda > 0 ? <>{formatARS(f.deuda)}{f.proximo_vencimiento && <span className="block text-xs text-ink-40">vence {fechaCorta(f.proximo_vencimiento)}</span>}</> : <span className="text-ink-40">—</span>}
                    </td>
                    <td className="px-3 py-3"><span className={cn("rounded-full px-2 py-0.5 text-xs", f.estado === "activo" ? "bg-snow-green" : "bg-wash")}>{f.estado === "activo" ? "Activo" : "Inactivo"}</span></td>
                    <td className="px-3 py-3 text-right">
                      <span className="inline-flex gap-1" onClick={(e) => e.stopPropagation()}>
                        <button aria-label={`Editar ${f.nombre}`} onClick={() => setPanel({ abierto: true, proveedor: f })} className="grid size-8 place-items-center rounded-lg text-ink-60 hover:bg-black/5"><Pencil className="size-4" /></button>
                        {puedeEscribir && (
                          <button aria-label={f.estado === "activo" ? `Desactivar ${f.nombre}` : `Activar ${f.nombre}`}
                            onClick={() => start(() => cambiarEstado(f.id, f.estado === "activo" ? "inactivo" : "activo"))}
                            className="grid size-8 place-items-center rounded-lg text-ink-60 hover:bg-black/5"><Power className="size-4" /></button>
                        )}
                      </span>
                    </td>
                  </motion.tr>
                ))}
              </AnimatePresence>
            </tbody>
          </table>
          {visibles.length === 0 && <p className="p-8 text-center text-ink-40">Ningún proveedor coincide con la búsqueda.</p>}
        </div>
      )}

      <AnimatePresence>
        {panel.abierto && (
          <>
            <motion.div key="fondo" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={cerrar} className="fixed inset-0 z-30 bg-ink/20" />
            <motion.aside key="panel" role="dialog" aria-modal="true" aria-label={panel.proveedor ? "Editar proveedor" : "Nuevo proveedor"}
              initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={{ type: "spring", stiffness: 380, damping: 40 }}
              className="fixed inset-y-0 right-0 z-40 flex w-full max-w-[560px] flex-col bg-white shadow-2xl">
              <div className="flex items-center gap-3 px-6 py-5">
                <h2 className="text-lg font-semibold">{panel.proveedor ? panel.proveedor.nombre : "Nuevo proveedor"}</h2>
                {panel.proveedor && <span className="text-ink-40 tabular-nums">#{String(panel.proveedor.codigo).padStart(5, "0")}</span>}
                <button onClick={cerrar} aria-label="Cerrar" className="ml-auto grid size-8 place-items-center rounded-lg hover:bg-wash"><X className="size-4" /></button>
              </div>
              <ProveedorForm key={panel.proveedor?.id ?? "nuevo"} proveedor={panel.proveedor} campos={campos} onDone={cerrar} onCancel={cerrar} />
            </motion.aside>
          </>
        )}
      </AnimatePresence>
      <Drawer open={importando} onClose={() => setImportando(false)} title="Importar proveedores" width={640}>
        {importando && <Importar onDone={() => setImportando(false)} />}
      </Drawer>
    </>
  );
}
