"use client";
import { ComprasDelProveedor } from "@/components/comprobantes/visor";
import { motion } from "motion/react";
import { ChevronDown, CircleCheck, Eye, FileText, Trash2 } from "lucide-react";
import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { eliminarDocumento, listarDocumentos, marcarControlado, cambiarCategoria, prepararSubida, registrarDocumento, urlDocumento, type Documento } from "@/app/(app)/proveedores/archivos-actions";
import { listarComprobantes, type Comprobante } from "@/app/(app)/proveedores/comprobantes-actions";
import { Select } from "@/components/ui/select";
import { Tooltip } from "@/components/ui/tooltip";
import { ZonaCarga, type CargaArchivo } from "@/components/ui/zona-carga";
import { avisar, confirmar } from "@/lib/confirmar";
import { TIPOS_DOCUMENTO } from "@/lib/documentos";
import { nombreComprobante } from "@/lib/comprobantes";
import { fechaCorta } from "@/lib/format";
import { formatPesos } from "@/lib/pesos";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { comprimir } from "@/lib/comprimir";
import { DetalleComprobante } from "./detalle-comprobante";

const MAX = 10 * 1024 * 1024;
const nombreTipo = (t: string) => TIPOS_DOCUMENTO.find(([k]) => k === t)?.[1] ?? "Sin categoría";
const tamano = (b: number) => (b < 1048576 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1048576).toFixed(1)} MB`);

/** En un proveedor nuevo los archivos esperan acá; el formulario los sube cuando ya existe. Devuelve los que fallaron. */
export type DocumentosPendientes = { subirA: (proveedorId: string) => Promise<string[]>; agregar: (file: File, tipo: string) => void };

/** Sube el archivo al legajo. Si algo falla, lanza el motivo y no deja el archivo suelto. */
async function guardarArchivo(proveedorId: string, file: File, tipo: string) {
  const prep = await prepararSubida(proveedorId, file.name);
  if (!prep.ok || !prep.path) throw new Error(prep.message);
  const sb = createClient();
  const { error } = await sb.storage.from("proveedores-docs").upload(prep.path, file, { contentType: file.type || undefined });
  if (error) throw new Error("No se pudo subir el archivo.");
  const reg = await registrarDocumento({ proveedorId, path: prep.path, nombre: file.name, tipo, mime: file.type, tamano: file.size, fecha: new Date().toISOString().slice(0, 10) });
  if (!reg.ok) { await sb.storage.from("proveedores-docs").remove([prep.path]); throw new Error(reg.message); }
}

export function PestanaDocumentos({ proveedorId = "", puedeEscribir, activa, ref }: { /** Vacío mientras el proveedor todavía no se creó. */ proveedorId?: string; puedeEscribir: boolean; activa: boolean; ref?: React.Ref<DocumentosPendientes> }) {
  const enEspera = useRef(new Map<string, { file: File; tipo: string }>());
  const [docs, setDocs] = useState<Documento[] | null>(proveedorId ? null : []);
  const [cargas, setCargas] = useState<CargaArchivo[]>([]);
  const [tipo, setTipo] = useState("otro");
  const [filtro, setFiltro] = useState("todos");
  const timers = useRef(new Map<string, ReturnType<typeof setInterval>>());

  const [comprobantes, setComprobantes] = useState<Comprobante[]>([]);
  const [abierto, setAbierto] = useState<string | null>(null);

  const recargar = useCallback(() => {
    if (!proveedorId) return;
    void listarDocumentos(proveedorId).then(setDocs);
    void listarComprobantes(proveedorId).then(setComprobantes);
  }, [proveedorId]);
  // Se recarga al entrar a la pestaña: «Cargar comprobante» vive fuera de este formulario.
  useEffect(() => { if (activa) recargar(); }, [activa, recargar]);
  useEffect(() => { const t = timers.current; return () => t.forEach(clearInterval); }, []);

  const actualizar = (id: string, c: Partial<CargaArchivo>) => setCargas((x) => x.map((a) => (a.id === id ? { ...a, ...c } : a)));
  const frenar = (id: string) => { const t = timers.current.get(id); if (t) clearInterval(t); timers.current.delete(id); };

  async function subir(original: File, tipoDoc: string) {
    const id = crypto.randomUUID();
    setCargas((c) => [...c, { id, nombre: original.name, tamano: original.size, progreso: 8, estado: "procesando" }]);
    const file = await comprimir(original, (n, total) => actualizar(id, { progreso: (n / total) * 90, detalle: `Comprimiendo página ${n} de ${total}…` }));
    actualizar(id, { nombre: file.name, tamano: file.size, detalle: undefined });
    if (file.size > MAX) { actualizar(id, { estado: "error", detalle: "Supera los 10 MB." }); return; }
    if (!proveedorId) {
      enEspera.current.set(id, { file, tipo: tipoDoc });
      actualizar(id, { estado: "listo", progreso: 100, detalle: `Se sube al crear el proveedor · ${nombreTipo(tipoDoc)}` });
      return;
    }
    timers.current.set(id, setInterval(() => setCargas((c) => c.map((x) => (x.id === id && x.progreso < 90 ? { ...x, progreso: x.progreso + Math.max(1, (90 - x.progreso) / 8) } : x))), 300));
    try {
      await guardarArchivo(proveedorId, file, tipoDoc);
      frenar(id); actualizar(id, { estado: "listo", progreso: 100, detalle: `Guardado · ${nombreTipo(tipoDoc)}` });
      recargar();
      setTimeout(() => setCargas((c) => c.filter((x) => x.id !== id)), 3500);
    } catch (e) {
      frenar(id); actualizar(id, { estado: "error", detalle: e instanceof Error && e.message ? e.message : "No se pudo subir el archivo." });
    }
  }

  useImperativeHandle(ref, () => ({
    agregar(file: File, t: string) { void subir(file, t); },
    async subirA(id: string) {
      const fallidos: string[] = [];
      for (const { file, tipo: t } of enEspera.current.values()) await guardarArchivo(id, file, t).catch(() => fallidos.push(file.name));
      enEspera.current.clear();
      return fallidos;
    },
  }));

  async function ver(d: Documento) {
    const w = window.open("", "_blank"); // se abre antes del await para que el navegador no lo bloquee
    const r = await urlDocumento(d.id);
    if (!r.ok || !r.url) { w?.close(); await avisar("No se pudo abrir", r.message); return; }
    if (w) w.location.href = r.url; else window.location.href = r.url;
  }
  async function recategorizar(d: Documento, nuevo: string) {
    setDocs((x) => x && x.map((y) => (y.id === d.id ? { ...y, tipo: nuevo } : y)));
    const r = await cambiarCategoria(d.id, nuevo);
    if (!r.ok) { await avisar("No se pudo cambiar la categoría", r.message); recargar(); }
  }
  async function alternar(d: Documento) {
    setDocs((x) => x && x.map((y) => (y.id === d.id ? { ...y, controlado: !y.controlado } : y)));
    const r = await marcarControlado(d.id, !d.controlado);
    if (!r.ok) { await avisar("No se pudo actualizar", r.message); recargar(); }
  }
  async function borrar(d: Documento) {
    if (!(await confirmar({ titulo: "¿Eliminar este documento?", mensaje: `Se elimina "${d.nombre}" de forma definitiva.`, confirmar: "Eliminar", peligro: true }))) return;
    const r = await eliminarDocumento(d.id);
    if (!r.ok) await avisar("No se pudo eliminar", r.message); else recargar();
  }

  const conteo = useMemo(() => { const c: Record<string, number> = {}; (docs ?? []).forEach((d) => (c[d.tipo] = (c[d.tipo] ?? 0) + 1)); return c; }, [docs]);
  const visibles = (docs ?? []).filter((d) => filtro === "todos" || d.tipo === filtro);
  const pendientes = (docs ?? []).filter((d) => !d.controlado).length;
  const porId = new Map(comprobantes.map((c) => [c.id, c]));
  const conArchivo = new Set((docs ?? []).map((d) => d.comprobante_id));
  const sinArchivo = comprobantes.filter((c) => !conArchivo.has(c.id));
  const alternarDetalle = (id: string) => setAbierto((x) => (x === id ? null : id));

  return (
    <div className="space-y-6">
      {puedeEscribir && (
        <div className="space-y-3">
          <div className="flex items-center gap-3">
            <span className="text-sm text-ink-60">Categoría de lo que subas</span>
            <Select value={tipo} onChange={setTipo} options={TIPOS_DOCUMENTO} placeholder={null} className="w-56" aria-label="Categoría" />
          </div>
          <ZonaCarga archivos={cargas} onArchivos={(f) => f.forEach((x) => subir(x, tipo))} onQuitar={(id) => { frenar(id); enEspera.current.delete(id); setCargas((c) => c.filter((x) => x.id !== id)); }}
            titulo="Arrastrá cualquier documento del proveedor" ayuda="Archivos de hasta 10 MB (los PDF y fotos pesados se comprimen solos): facturas, comprobantes, remitos, contratos… Sin análisis automático. La categoría la elegís vos y la podés cambiar después." />
        </div>
      )}

      {proveedorId && <ComprasDelProveedor proveedorId={proveedorId} activa={activa} />}

      {proveedorId && <section>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h3 className="mr-auto text-xs font-semibold uppercase tracking-wide text-ink-40">
            Legajo{docs ? ` · ${docs.length} documentos` : ""}{pendientes > 0 && <span className="ml-2 rounded-full bg-[#c2410c]/10 px-2 py-0.5 normal-case tracking-normal text-[#c2410c]">{pendientes} sin controlar</span>}
          </h3>
          {docs && docs.length > 0 && (["todos", ...TIPOS_DOCUMENTO.map(([k]) => k).filter((k) => conteo[k])] as string[]).map((k) => (
            <button key={k} type="button" onClick={() => setFiltro(k)} className={cn("h-7 rounded-full px-3 text-xs transition-colors", filtro === k ? "bg-ink text-white" : "bg-wash text-ink-60 hover:text-ink")}>
              {k === "todos" ? "Todos" : `${nombreTipo(k)} · ${conteo[k]}`}
            </button>
          ))}
        </div>
        {docs === null ? <p className="py-8 text-center text-ink-40">Cargando…</p>
          : docs.length === 0 ? (
            <div className="grid place-items-center rounded-2xl bg-wash px-6 py-10 text-center"><div><FileText className="mx-auto mb-2 size-7 text-ink-40" strokeWidth={1.5} /><p className="font-semibold">Todavía no hay documentos</p><p className="text-ink-40">Cargá facturas, comprobantes de pago, remitos y contratos de este proveedor.</p></div></div>
          ) : (
            <ul className="space-y-2">
              {visibles.map((d, i) => {
                const c = d.comprobante_id ? porId.get(d.comprobante_id) : undefined;
                return (
                <motion.li key={d.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.03 }}
                  className="rounded-xl border border-line bg-white">
                  <div className="flex items-center gap-3 p-3">
                  <span className="grid size-10 flex-none place-items-center rounded-lg bg-wash text-ink-60"><FileText className="size-5" strokeWidth={1.6} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{d.nombre}</p>
                    <p className="text-xs text-ink-40">{fechaCorta(d.fecha_documento)} · {tamano(d.tamano)}</p>
                    {c && (
                      <button type="button" aria-expanded={abierto === d.id} onClick={() => alternarDetalle(d.id)} className="mt-0.5 flex items-center gap-1 text-xs font-medium text-ink-60 hover:text-ink">
                        <ChevronDown className={cn("size-3.5 transition-transform", abierto === d.id && "rotate-180")} />
                        {c.comprobante_items.length} renglones · {formatPesos(c.total)}
                      </button>
                    )}
                  </div>
                  {puedeEscribir
                    ? <Select value={d.tipo} onChange={(v) => recategorizar(d, v)} options={TIPOS_DOCUMENTO} placeholder={null} right aria-label={`Categoría de ${d.nombre}`} className="h-8 w-44 flex-none text-xs" />
                    : <span className="flex-none rounded-full bg-wash px-2 py-0.5 text-xs text-ink-60">{nombreTipo(d.tipo)}</span>}
                  <Tooltip texto={d.controlado ? "Marcar como sin controlar" : "Marcar como controlado"}>
                    <button type="button" disabled={!puedeEscribir} onClick={() => alternar(d)} aria-pressed={d.controlado} aria-label={d.controlado ? "Controlado" : "Sin controlar"}
                      className={cn("flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs transition-colors", d.controlado ? "bg-snow-green text-[#2f855a]" : "bg-wash text-ink-60 hover:text-ink")}>
                      <CircleCheck className="size-4" /> {d.controlado ? "Controlado" : "Sin controlar"}
                    </button>
                  </Tooltip>
                  <Tooltip texto="Ver documento"><button type="button" aria-label={`Ver ${d.nombre}`} onClick={() => ver(d)} className="grid size-8 place-items-center rounded-lg text-ink-60 hover:bg-black/5"><Eye className="size-4" /></button></Tooltip>
                  {puedeEscribir && <Tooltip texto="Eliminar documento"><button type="button" aria-label={`Eliminar ${d.nombre}`} onClick={() => borrar(d)} className="grid size-8 place-items-center rounded-lg text-ink-60 hover:bg-[#c0392b]/10 hover:text-[#c0392b]"><Trash2 className="size-4" /></button></Tooltip>}
                  </div>
                  {c && abierto === d.id && <DetalleComprobante c={c} puedeEscribir={puedeEscribir} onBorrado={recargar} />}
                </motion.li>
                );
              })}
              {visibles.length === 0 && <p className="p-6 text-center text-ink-40">No hay documentos de este tipo.</p>}
            </ul>
          )}
      </section>}

      {sinArchivo.length > 0 && (
        <section>
          <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-ink-40">Comprobantes cargados sin archivo</h3>
          <ul className="space-y-2">
            {sinArchivo.map((c) => (
              <li key={c.id} className="rounded-xl border border-line bg-white">
                <button type="button" aria-expanded={abierto === c.id} onClick={() => alternarDetalle(c.id)} className="flex w-full items-center gap-3 p-3 text-left">
                  <ChevronDown className={cn("size-4 flex-none text-ink-40 transition-transform", abierto === c.id && "rotate-180")} />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{nombreComprobante(c.tipo, c.punto_venta, c.numero)}</span>
                  <span className="text-sm tabular-nums">{formatPesos(c.total)}</span>
                </button>
                {abierto === c.id && <DetalleComprobante c={c} puedeEscribir={puedeEscribir} onBorrado={recargar} />}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
