"use client";
import type { Plazo } from "@/lib/plazos";
import { AnimatePresence, motion } from "motion/react";
import { Download, Eye, FileSpreadsheet, FileText, Pencil, Plus, Power, ScanLine, Search, Trash2, Truck, Upload } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { cambiarEstado, eliminarProveedor } from "@/app/(app)/proveedores/actions";
import { formatARS } from "@/lib/format";
import type { CampoDef, FijoCfg } from "@/lib/campos";
import type { Database } from "@/types/database";
import { cn } from "@/lib/utils";
import { Drawer } from "@/components/ui/drawer";
import { Tooltip } from "@/components/ui/tooltip";
import { avisar, confirmar } from "@/lib/confirmar";
import { exportarExcel, exportarPdf } from "@/lib/exportar-proveedores";
import { CargarComprobante } from "./cargar-comprobante";
import { Importar } from "./importar";
import { FichaProveedor } from "./ficha";
import { ProveedorForm } from "./proveedor-form";

export type Fila = Database["public"]["Tables"]["proveedores"]["Row"] & { deuda: number; proximo_vencimiento: string | null; sin_lista: boolean; plazo: Plazo | null };
type Filtro = "todos" | "activo" | "inactivo";

const sigla = (n: string) => n.split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");
const fechaCorta = (iso: string) => new Date(iso + "T00:00:00").toLocaleDateString("es-AR", { day: "2-digit", month: "short" });

export type CampoExtra = CampoDef;

export function ProveedoresView({ filas, campos, fijos, puedeEscribir }: { filas: Fila[]; campos: CampoExtra[]; fijos: FijoCfg[]; puedeEscribir: boolean }) {
  const [q, setQ] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [panel, setPanel] = useState<{ abierto: boolean; proveedor: Fila | null }>({ abierto: false, proveedor: null });
  const [importando, setImportando] = useState(false);
  const [ver, setVer] = useState<Fila | null>(null);
  const [menuExp, setMenuExp] = useState(false);
  const [exportando, setExportando] = useState(false);
  const [, start] = useTransition();
  const [cargando, setCargando] = useState(false);
  const sucio = useRef(false);
  const marcarSucio = useCallback((v: boolean) => { sucio.current = v; }, []);
  // Un clic afuera o Escape no pueden tirar una carga a medio revisar sin preguntar.
  const cerrarCarga = useCallback(async () => {
    if (sucio.current && !(await confirmar({ titulo: "¿Descartar esta carga?", mensaje: "El comprobante todavía no se guardó.", confirmar: "Descartar", peligro: true }))) return;
    sucio.current = false; setCargando(false);
  }, []);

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

  const alternarEstado = async (f: Fila) => {
    const activar = f.estado !== "activo";
    const ok = await confirmar({
      titulo: activar ? "¿Querés activar este proveedor?" : "¿Querés desactivar este proveedor?",
      mensaje: activar ? `${f.nombre} vuelve a estar disponible para nuevos pedidos.` : `${f.nombre} deja de estar disponible para nuevos pedidos. Sus datos y su historial se conservan.`,
      confirmar: activar ? "Activar" : "Desactivar",
    });
    if (ok) start(() => cambiarEstado(f.id, activar ? "activo" : "inactivo"));
  };
  const borrar = async (f: Fila) => {
    const ok = await confirmar({ titulo: "¿Eliminar este proveedor?", mensaje: `Se elimina ${f.nombre} de forma definitiva. No se puede deshacer.`, confirmar: "Eliminar", peligro: true });
    if (!ok) return;
    const r = await eliminarProveedor(f.id);
    if (!r.ok) await avisar("No se pudo eliminar", r.message);
  };

  useEffect(() => {
    if (!menuExp) return;
    const cerrarMenu = () => setMenuExp(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && cerrarMenu();
    window.addEventListener("click", cerrarMenu);
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("click", cerrarMenu); window.removeEventListener("keydown", onKey); };
  }, [menuExp]);
  const exportar = async (tipo: "xlsx" | "pdf") => {
    setMenuExp(false); setExportando(true);
    try { await (tipo === "xlsx" ? exportarExcel(visibles) : exportarPdf(visibles)); }
    catch { await avisar("No se pudo exportar", "Probá de nuevo en unos segundos."); }
    finally { setExportando(false); }
  };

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
            <div className="relative">
              <button onClick={(e) => { e.stopPropagation(); setMenuExp((v) => !v); }} disabled={exportando || visibles.length === 0} aria-haspopup="menu" aria-expanded={menuExp}
                className="flex h-10 items-center gap-2 rounded-lg bg-wash px-4 text-ink-60 transition-colors hover:text-ink disabled:opacity-50">
                <Download className="size-4" /> {exportando ? "Exportando…" : "Exportar"}
              </button>
              <AnimatePresence>
                {menuExp && (
                  <motion.div role="menu" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.12 }}
                    className="absolute right-0 top-full z-40 mt-2 w-44 rounded-xl border border-line bg-white p-1 shadow-lg">
                    <button role="menuitem" onClick={() => exportar("xlsx")} className="flex h-9 w-full items-center gap-2 rounded-lg px-3 text-left hover:bg-wash"><FileSpreadsheet className="size-4 text-ink-60" /> Excel (.xlsx)</button>
                    <button role="menuitem" onClick={() => exportar("pdf")} className="flex h-9 w-full items-center gap-2 rounded-lg px-3 text-left hover:bg-wash"><FileText className="size-4 text-ink-60" /> PDF</button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            <button onClick={() => setImportando(true)} className="flex h-10 items-center gap-2 rounded-lg bg-wash px-4 text-ink-60 transition-colors hover:text-ink">
              <Upload className="size-4" /> Importar
            </button>
            <button onClick={() => setCargando(true)} className="flex h-10 items-center gap-2 rounded-lg bg-wash px-4 text-ink-60 transition-colors hover:text-ink">
              <ScanLine className="size-4" /> Cargar comprobante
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
                        <span><b className="block font-medium">{f.nombre}</b><span className="text-xs text-ink-40">{f.rubro ?? "Sin rubro"}</span>{f.sin_lista && f.estado === "activo" && <span className="ml-2 whitespace-nowrap rounded-full bg-snow-yellow px-2 py-0.5 text-xs">Falta lista de precios</span>}</span>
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
                        <Tooltip texto="Ver ficha">
                          <button aria-label={`Ver ficha de ${f.nombre}`} onClick={() => setVer(f)} className="grid size-8 place-items-center rounded-lg text-ink-60 hover:bg-black/5"><Eye className="size-4" /></button>
                        </Tooltip>
                        <Tooltip texto="Editar proveedor">
                          <button aria-label={`Editar ${f.nombre}`} onClick={() => setPanel({ abierto: true, proveedor: f })} className="grid size-8 place-items-center rounded-lg text-ink-60 hover:bg-black/5"><Pencil className="size-4" /></button>
                        </Tooltip>
                        {puedeEscribir && (
                          <>
                            <Tooltip texto={f.estado === "activo" ? "Desactivar proveedor" : "Activar proveedor"}>
                              <button aria-label={f.estado === "activo" ? `Desactivar ${f.nombre}` : `Activar ${f.nombre}`} onClick={() => alternarEstado(f)}
                                className="grid size-8 place-items-center rounded-lg text-ink-60 hover:bg-black/5"><Power className="size-4" /></button>
                            </Tooltip>
                            <Tooltip texto="Eliminar proveedor">
                              <button aria-label={`Eliminar ${f.nombre}`} onClick={() => borrar(f)}
                                className="grid size-8 place-items-center rounded-lg text-ink-60 hover:bg-[#c0392b]/10 hover:text-[#c0392b]"><Trash2 className="size-4" /></button>
                            </Tooltip>
                          </>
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

      <Drawer open={panel.abierto} onClose={cerrar} title={panel.proveedor ? panel.proveedor.nombre : "Nuevo proveedor"} subtitle={panel.proveedor ? `#${String(panel.proveedor.codigo).padStart(5, "0")}` : undefined} width={620}>
        {panel.abierto && <ProveedorForm key={panel.proveedor?.id ?? "nuevo"} proveedor={panel.proveedor} campos={campos} fijos={fijos} onDone={cerrar} onCancel={cerrar}
          onAbrir={(id) => { const f = filas.find((x) => x.id === id); if (f) { sucio.current = false; setPanel({ abierto: true, proveedor: f }); } }} />}
      </Drawer>
      <Drawer open={!!ver} onClose={() => setVer(null)} title={ver?.nombre ?? ""} subtitle={ver ? `#${String(ver.codigo).padStart(5, "0")}${ver.rubro ? ` · ${ver.rubro}` : ""}` : undefined} width={560}>
        {ver && <FichaProveedor proveedor={filas.find((x) => x.id === ver.id) ?? ver} campos={campos} fijos={fijos} puedeEscribir={puedeEscribir} onEditar={() => { const f = ver; setVer(null); setPanel({ abierto: true, proveedor: f }); }} />}
      </Drawer>
      <Drawer open={cargando} onClose={cerrarCarga} title="Cargar comprobante" width={1040}>
        {cargando && <CargarComprobante proveedores={filas} onSucio={marcarSucio} onDone={() => { sucio.current = false; setCargando(false); }} />}
      </Drawer>
      <Drawer open={importando} onClose={() => setImportando(false)} title="Importar proveedores" width={640}>
        {importando && <Importar onDone={() => setImportando(false)} />}
      </Drawer>
    </>
  );
}
