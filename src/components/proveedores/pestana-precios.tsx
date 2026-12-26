"use client";
import { AnimatePresence, motion } from "motion/react";
import { Search, Sparkles, Tag, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { eliminarPrecio, guardarPrecios, listarPrecios, type Precio } from "@/app/(app)/proveedores/archivos-actions";
import { InputMask } from "@/components/ui/input-mask";
import { Tooltip } from "@/components/ui/tooltip";
import { ZonaCarga, type CargaArchivo } from "@/components/ui/zona-carga";
import { avisar, confirmar } from "@/lib/confirmar";
import { formatARS } from "@/lib/format";
import { formatPesos, parsePesos } from "@/lib/pesos";

type Borrador = { id: string; producto: string; unidad: string; precio: string; origen: string };
const celda = "h-9 w-full rounded-md border border-transparent bg-transparent px-2 outline-none hover:border-line focus:border-line focus:bg-white focus:ring-2 focus:ring-ink/10";
const MAX = 4 * 1024 * 1024;
const ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp,.xlsx,.csv,application/pdf,image/jpeg,image/png,image/webp";

export function PestanaPrecios({ proveedorId, puedeEscribir }: { proveedorId: string; puedeEscribir: boolean }) {
  const [guardados, setGuardados] = useState<Precio[] | null>(null);
  const [cargas, setCargas] = useState<CargaArchivo[]>([]);
  const [borrador, setBorrador] = useState<Borrador[]>([]);
  const [guardando, setGuardando] = useState(false);
  const [q, setQ] = useState("");
  const timers = useRef(new Map<string, ReturnType<typeof setInterval>>());

  const recargar = useCallback(() => { void listarPrecios(proveedorId).then(setGuardados); }, [proveedorId]);
  useEffect(() => { let vivo = true; void listarPrecios(proveedorId).then((d) => vivo && setGuardados(d)); return () => { vivo = false; }; }, [proveedorId]);
  useEffect(() => { const t = timers.current; return () => t.forEach(clearInterval); }, []);

  const actualizar = (id: string, cambios: Partial<CargaArchivo>) => setCargas((c) => c.map((x) => (x.id === id ? { ...x, ...cambios } : x)));
  const frenar = (id: string) => { const t = timers.current.get(id); if (t) clearInterval(t); timers.current.delete(id); };

  async function procesar(file: File) {
    const id = crypto.randomUUID();
    setCargas((c) => [...c, { id, nombre: file.name, tamano: file.size, progreso: 6, estado: "procesando" }]);
    if (file.size > MAX) { actualizar(id, { estado: "error", detalle: "Supera los 4 MB." }); return; }
    // El progreso es estimado (la IA no informa avance): sube rápido y se frena en 92% hasta que responde.
    timers.current.set(id, setInterval(() => setCargas((c) => c.map((x) => (x.id === id && x.progreso < 92 ? { ...x, progreso: x.progreso + Math.max(1, (92 - x.progreso) / 12) } : x))), 400));
    try {
      const fd = new FormData(); fd.set("archivo", file);
      const r = await fetch("/api/proveedores/extraer-precios", { method: "POST", body: fd });
      const j = await r.json().catch(() => ({}));
      frenar(id);
      if (!r.ok) { actualizar(id, { estado: "error", detalle: j.message ?? "No se pudo leer el archivo." }); return; }
      const items = (j.items ?? []) as { producto: string; unidad: string | null; precio: number }[];
      if (!items.length) { actualizar(id, { estado: "error", progreso: 100, detalle: "No encontramos productos con precio." }); return; }
      setBorrador((b) => [...b, ...items.map((it) => ({ id: crypto.randomUUID(), producto: it.producto, unidad: it.unidad ?? "", precio: formatPesos(it.precio), origen: file.name }))]);
      actualizar(id, { estado: "listo", progreso: 100, detalle: `${items.length} productos detectados` });
    } catch {
      frenar(id); actualizar(id, { estado: "error", detalle: "Falló la conexión. Probá de nuevo." });
    }
  }

  const editar = (id: string, c: Partial<Borrador>) => setBorrador((x) => x.map((y) => (y.id === id ? { ...y, ...c } : y)));

  async function guardar() {
    const filas = borrador.map((b) => ({ producto: b.producto, unidad: b.unidad || null, precio: parsePesos(b.precio), origen: b.origen }));
    if (filas.some((f) => !f.producto.trim() || Number.isNaN(f.precio))) { await avisar("Revisá la lista", "Hay productos sin nombre o con un precio inválido. Corregilos o quitalos antes de guardar."); return; }
    setGuardando(true);
    const r = await guardarPrecios(proveedorId, filas);
    setGuardando(false);
    if (!r.ok) { await avisar("No se pudo guardar", r.message); return; }
    setBorrador([]); setCargas([]); recargar();
  }

  async function borrar(p: Precio) {
    if (!(await confirmar({ titulo: "¿Eliminar este producto?", mensaje: `Se quita "${p.producto}" de la lista de precios.`, confirmar: "Eliminar", peligro: true }))) return;
    const r = await eliminarPrecio(p.id);
    if (!r.ok) await avisar("No se pudo eliminar", r.message); else recargar();
  }

  const visibles = useMemo(() => { const t = q.trim().toLowerCase(); return (guardados ?? []).filter((g) => !t || g.producto.toLowerCase().includes(t)); }, [guardados, q]);

  return (
    <div className="space-y-6">
      {puedeEscribir && (
        <ZonaCarga conIA archivos={cargas} onArchivos={(f) => f.forEach(procesar)} onQuitar={(id) => { frenar(id); setCargas((c) => c.filter((x) => x.id !== id)); }}
          accept={ACCEPT} titulo="Arrastrá tu lista de precios" etiquetaProceso="Leyendo con IA…"
          ayuda="PDF, imagen, Excel o CSV de hasta 4 MB. La IA detecta los productos y sus precios para que los revises antes de guardar." />
      )}

      <AnimatePresence>
        {borrador.length > 0 && (
          <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }} className="rounded-2xl border border-[#c2410c]/30 bg-[#c2410c]/[.04] p-3">
            <div className="mb-2 flex items-center gap-2 px-1">
              <Sparkles className="size-4 text-[#c2410c]" />
              <h3 className="font-semibold">Revisá lo que detectó la IA</h3>
              <span className="text-xs text-ink-40">{borrador.length} productos · editá lo que haga falta</span>
            </div>
            <div className="max-h-72 overflow-auto rounded-xl bg-white">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-white text-left text-xs text-ink-40"><tr><th className="px-3 py-2 font-normal">Producto</th><th className="w-28 px-1 py-2 font-normal">Unidad</th><th className="w-32 px-1 py-2 font-normal">Precio</th><th className="w-10" /></tr></thead>
                <tbody>
                  {borrador.map((b) => (
                    <tr key={b.id} className="border-t border-line">
                      <td className="px-1 py-0.5"><input className={celda} defaultValue={b.producto} aria-label="Producto" onChange={(e) => editar(b.id, { producto: e.target.value })} /></td>
                      <td className="px-1 py-0.5"><input className={celda} defaultValue={b.unidad} aria-label="Unidad" onChange={(e) => editar(b.id, { unidad: e.target.value })} /></td>
                      <td className="px-1 py-0.5"><InputMask mascara="pesos" className={celda + " tabular-nums"} defaultValue={b.precio} aria-label="Precio" onChange={(e) => editar(b.id, { precio: e.currentTarget.value })} /></td>
                      <td className="px-1"><button type="button" aria-label={`Quitar ${b.producto}`} onClick={() => setBorrador((x) => x.filter((y) => y.id !== b.id))} className="grid size-8 place-items-center rounded-lg text-ink-40 hover:bg-black/5 hover:text-[#c0392b]"><Trash2 className="size-4" /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-3 flex justify-end gap-2">
              <button type="button" onClick={() => { setBorrador([]); setCargas([]); }} className="h-10 rounded-lg px-4 text-ink-60 hover:bg-white">Descartar</button>
              <button type="button" disabled={guardando} onClick={guardar} className="h-10 rounded-lg bg-ink px-5 font-medium text-white disabled:opacity-60">{guardando ? "Guardando…" : `Guardar ${borrador.length} productos`}</button>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      <section>
        <div className="mb-2 flex items-center gap-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-40">Lista vigente{guardados ? ` · ${guardados.length}` : ""}</h3>
          {(guardados?.length ?? 0) > 6 && (
            <div className="relative ml-auto w-56"><Search className="absolute left-3 top-2.5 size-4 text-ink-40" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar producto" aria-label="Buscar producto" className="h-9 w-full rounded-lg bg-wash pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-ink/20" /></div>
          )}
        </div>
        {guardados === null ? <p className="py-8 text-center text-ink-40">Cargando…</p>
          : guardados.length === 0 ? (
            <div className="grid place-items-center rounded-2xl bg-wash px-6 py-10 text-center"><div><Tag className="mx-auto mb-2 size-7 text-ink-40" strokeWidth={1.5} /><p className="font-semibold">Todavía no hay precios cargados</p><p className="text-ink-40">Subí la lista del proveedor y la IA arma el listado.</p></div></div>
          ) : (
            <div className="max-h-[360px] overflow-auto rounded-2xl bg-wash p-1">
              <table className="w-full text-sm">
                <tbody>
                  {visibles.map((g) => (
                    <tr key={g.id} className="border-b border-line last:border-0">
                      <td className="px-3 py-2.5"><b className="font-medium">{g.producto}</b>{g.origen && <span className="block text-xs text-ink-40">de {g.origen}</span>}</td>
                      <td className="px-3 py-2.5 text-ink-60">{g.unidad ?? "—"}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-medium tabular-nums">{formatARS(g.precio)}</td>
                      <td className="w-10 px-1">{puedeEscribir && <Tooltip texto="Eliminar producto"><button type="button" aria-label={`Eliminar ${g.producto}`} onClick={() => borrar(g)} className="grid size-8 place-items-center rounded-lg text-ink-40 hover:bg-black/5 hover:text-[#c0392b]"><Trash2 className="size-4" /></button></Tooltip>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {visibles.length === 0 && <p className="p-6 text-center text-ink-40">Ningún producto coincide.</p>}
            </div>
          )}
      </section>
    </div>
  );
}
