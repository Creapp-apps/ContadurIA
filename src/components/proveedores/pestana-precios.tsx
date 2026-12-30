"use client";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { comprimir } from "@/lib/comprimir";
import { Buscador, Encabezado, coincide, ordenar, type Orden } from "./orden-lista";
import { Checkbox } from "@/components/ui/checkbox";
import { BorradoLista } from "./borrado-lista";
import { ClipboardPaste, Download, History, Pencil, Plus, Sparkles, Tag, Trash2 } from "lucide-react";
import { Fragment, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { contextoPrecios, eliminarListaPrecios, eliminarPrecio, eliminarPrecios, guardarDescuentos, guardarPrecios, marcarIvaLista, listarPrecios, type Precio } from "@/app/(app)/proveedores/archivos-actions";
import { InputMask } from "@/components/ui/input-mask";
import { FilaEdicion, FilaHistorial } from "./precio-manual";
import { descargarPlanilla, leerPlanilla } from "./planilla-precios";
import { buscarExistente, sugerirExistente } from "@/lib/cruce-precios";
import { Select } from "@/components/ui/select";
import { codigoIva, deCodigoIva, estadoIva, OPCIONES_IVA, sinIva, REGLA_SIN_DATOS, type ReglaIva } from "@/lib/iva";
import { Tooltip } from "@/components/ui/tooltip";
import { ZonaCarga, type CargaArchivo } from "@/components/ui/zona-carga";
import { avisar, confirmar } from "@/lib/confirmar";
import { formatPesos, parsePesos } from "@/lib/pesos";
import { formatUsd } from "@/lib/use-dolar";

type Borrador = { id: string; codigo: string; colores: string; producto: string; unidad: string; precio: string; iva: string; venta: number | null; rotulados: boolean; incluye: boolean | null; alicuota: number | null; origen: string; id_planilla?: string; destino?: string };
const celda = "h-9 w-full rounded-md border border-transparent bg-transparent px-2 outline-none hover:border-line focus:border-line focus:bg-white focus:ring-2 focus:ring-ink/10";
const MAX = 4 * 1024 * 1024;
const ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp,.xlsx,.csv,application/pdf,image/jpeg,image/png,image/webp";

const MENSAJES_PRECIOS = ["Abriendo tu lista…", "Leyendo renglón por renglón…", "Separando códigos, productos y colores…", "Buscando los precios…", "Revisando cuáles vienen sin precio…", "Fijándonos el IVA y los descuentos…", "Las listas largas tardan un poco más. Seguimos trabajando…", "Ordenando todo para que lo revises…"];

export type FilaNueva = Parameters<typeof guardarPrecios>[1][number];
/** En un proveedor nuevo, el formulario pide las filas revisadas y las guarda junto con él. `null` = falta corregir algo. */
export type PreciosPendientes = { preparar: () => Promise<{ filas: FilaNueva[]; descuentos: string | null } | null> };

export function PestanaPrecios({ proveedorId = "", puedeEscribir, usd = false, reglaNueva, ref }: { /** Vacío mientras el proveedor todavía no se creó. */ proveedorId?: string; puedeEscribir: boolean; usd?: boolean; reglaNueva?: ReglaIva; ref?: React.Ref<PreciosPendientes> }) {
  const precioTxt = (n: number) => (usd ? formatUsd(Number(n)) : formatPesos(n));
  const [guardados, setGuardados] = useState<Precio[] | null>(proveedorId ? null : []);
  const [cargas, setCargas] = useState<CargaArchivo[]>([]);
  const [detectados, setDetectados] = useState<string | null>(null); // escala leída en la carga, todavía sin guardar
  const [vigentes, setVigentes] = useState<string | null>(null);
  const [editandoDesc, setEditandoDesc] = useState<string | null>(null);
  const [borrador, setBorrador] = useState<Borrador[]>([]);
  const [guardando, setGuardando] = useState(false);
  const [q, setQ] = useState("");
  const [orden, setOrden] = useState<Orden>(null); // de la lista vigente
  // Búsqueda en la revisión: se fija qué filas mostrar al tipear, así una fila no desaparece mientras se corrige su nombre.
  const [busqueda, setBusqueda] = useState<{ q: string; ids: Set<string> | null }>({ q: "", ids: null });
  const [ordenRevision, setOrdenRevision] = useState<Orden>(null);
  const [borrando, setBorrando] = useState<{ filas: Precio[]; quedan: Precio[]; titulo?: string } | null>(null); // ya borrado, mientras se anima
  const [elegidos, setElegidos] = useState<Set<string>>(new Set()); // de la lista vigente
  const [marcados, setMarcados] = useState<Set<string>>(new Set()); // de la revisión
  const reducido = !!useReducedMotion();
  const [modoTexto, setModoTexto] = useState(false);
  const [texto, setTexto] = useState("");
  const [admin, setAdmin] = useState(false);
  const [reglaGuardada, setRegla] = useState<ReglaIva>(REGLA_SIN_DATOS);
  const regla = proveedorId ? reglaGuardada : reglaNueva ?? REGLA_SIN_DATOS;
  const [editando, setEditando] = useState<string | null>(null); // id del producto, o "nuevo"
  const [historial, setHistorial] = useState<string | null>(null);
  useEffect(() => { if (proveedorId) void contextoPrecios(proveedorId).then((c) => { setAdmin(c.admin); setRegla(c.regla); setVigentes(c.descuentos); }); }, [proveedorId, guardados]);
  // Lo que eligió la persona; si no tocó nada, lo que dice el documento; si no, lo habitual del proveedor.
  // Producto ya cargado que esta fila actualiza ("" = es nuevo). La persona puede corregirlo.
  const destinoDe = (b: Borrador) => {
    const lista = guardados ?? [];
    if (b.destino !== undefined) return b.destino;
    if (b.id_planilla && lista.some((g) => g.id === b.id_planilla)) return b.id_planilla;
    return buscarExistente(b, lista)?.id ?? "";
  };
  const sugerido = (b: Borrador) => (b.destino === undefined && !destinoDe(b) ? sugerirExistente(b, guardados ?? []) : undefined);
  const ivaDe = (b: Borrador) => {
    if (regla.siempreIncluido) return "inc";
    if (b.iva) return b.iva;
    // Manda el documento; si no aclara, la ficha del proveedor; recién después lo que ya tenía el producto.
    const actual = (guardados ?? []).find((g) => g.id === destinoDe(b));
    const e = estadoIva({ incluye_iva: b.incluye ?? regla.incluidoPorDefecto ?? actual?.incluye_iva ?? null, iva_alicuota: b.alicuota ?? actual?.iva_alicuota ?? null }, regla);
    return codigoIva(e.incluido, e.alicuota);
  };
  const situacion = (b: Borrador): { texto: string; tono: string } => {
    const actual = (guardados ?? []).find((g) => g.id === destinoDe(b));
    if (!actual) return { texto: "Nuevo", tono: "bg-snow-green" };
    const precio = parsePesos(b.precio);
    if (precio !== Number(actual.precio)) return { texto: `${precioTxt(Number(actual.precio))} → ${precioTxt(precio || 0)}`, tono: "bg-snow-yellow" };
    const e = estadoIva(actual, regla);
    return ivaDe(b) !== codigoIva(e.incluido, e.alicuota) ? { texto: "Cambia el IVA", tono: "bg-snow-yellow" } : { texto: "Mismo precio", tono: "bg-wash" };
  };
  const sinConfirmar = (guardados ?? []).filter((g) => estadoIva(g, regla).incluido == null).length;
  // Precios que dicen lo contrario de la ficha del proveedor (por ejemplo, si se cambió después de cargar la lista).
  const habitual = regla.siempreIncluido ? null : regla.incluidoPorDefecto;
  const distintos = habitual == null ? 0 : (guardados ?? []).filter((g) => g.incluye_iva != null && g.incluye_iva !== habitual).length;
  async function igualarFicha() {
    if (habitual == null) return;
    if (!(await confirmar({ titulo: "¿Actualizar el IVA de la lista?", mensaje: habitual ? "Todos los precios pasan a «IVA incluido»: el costo neto se calcula dividiendo por la alícuota." : "Todos los precios pasan a «+ IVA»: la alícuota se suma al precio de la lista.", confirmar: "Actualizar la lista" }))) return;
    const r = await marcarIvaLista(proveedorId, habitual, habitual ? null : regla.alicuota, true);
    if (!r.ok) await avisar("No se pudo actualizar", r.message); else recargar();
  }
  async function marcarLista(incluye: boolean) {
    const r = await marcarIvaLista(proveedorId, incluye, incluye ? null : regla.alicuota);
    if (!r.ok) await avisar("No se pudo actualizar", r.message); else recargar();
  }
  const terminarEdicion = (guardado: boolean) => { setEditando(null); if (guardado) recargar(); };
  const timers = useRef(new Map<string, ReturnType<typeof setInterval>>());

  const recargar = useCallback(() => { if (proveedorId) void listarPrecios(proveedorId).then(setGuardados); }, [proveedorId]);
  useEffect(() => { let vivo = true; if (proveedorId) void listarPrecios(proveedorId).then((d) => vivo && setGuardados(d)); return () => { vivo = false; }; }, [proveedorId]);
  useEffect(() => { const t = timers.current; return () => t.forEach(clearInterval); }, []);

  const actualizar = (id: string, cambios: Partial<CargaArchivo>) => setCargas((c) => c.map((x) => (x.id === id ? { ...x, ...cambios } : x)));
  const frenar = (id: string) => { const t = timers.current.get(id); if (t) clearInterval(t); timers.current.delete(id); };

  /** Achica el archivo mostrando el avance en la misma lista de cargas. */
  async function achicar(original: File) {
    const id = crypto.randomUUID();
    const file = await comprimir(original, (n, total) => setCargas((c) => [...c.filter((x) => x.id !== id), { id, nombre: original.name, tamano: original.size, progreso: (n / total) * 100, estado: "procesando", detalle: `Comprimiendo página ${n} de ${total}…` }]));
    setCargas((c) => c.filter((x) => x.id !== id));
    return file;
  }

  async function procesar(original: File) {
    const file = await achicar(original);
    if (file.size > MAX) { setCargas((c) => [...c, { id: crypto.randomUUID(), nombre: file.name, tamano: file.size, progreso: 100, estado: "error", detalle: "Supera los 4 MB incluso comprimido. Dividilo en partes." }]); return; }
    if (/\.xlsx$/i.test(file.name)) {
      const propia = await file.arrayBuffer().then(leerPlanilla).catch(() => null);
      if (propia) {
        sinFiltros(); setBorrador((b) => [...b, ...propia.filas.map((f) => ({ id: crypto.randomUUID(), codigo: f.codigo, colores: f.colores, producto: f.producto, unidad: f.unidad, precio: formatPesos(f.precio), iva: f.iva, venta: null, rotulados: false, incluye: null, alicuota: null, origen: file.name, id_planilla: f.id || undefined }))]);
        setCargas((c) => [...c, { id: crypto.randomUUID(), nombre: file.name, tamano: file.size, progreso: 100, estado: propia.filas.length ? "listo" : "error", detalle: `${propia.filas.length} productos leídos de tu planilla${propia.ignoradas ? ` · ${propia.ignoradas} filas sin nombre o precio válido` : ""}` }]);
        return;
      }
    }
    const fd = new FormData(); fd.set("archivo", file);
    void ejecutar(file.name, file.size, fd);
  }

  function procesarTexto() {
    const t = texto.trim();
    if (!t) return;
    const fd = new FormData(); fd.set("texto", t);
    void ejecutar("Mensaje pegado", new Blob([t]).size, fd);
    setTexto(""); setModoTexto(false);
  }

  async function ejecutar(nombre: string, tamano: number, fd: FormData) {
    const id = crypto.randomUUID();
    setCargas((c) => [...c, { id, nombre, tamano, progreso: 6, estado: "procesando" }]);
    // El progreso es estimado (la IA no informa avance): sube rápido y se frena en 92% hasta que responde.
    timers.current.set(id, setInterval(() => setCargas((c) => c.map((x) => (x.id === id && x.progreso < 92 ? { ...x, progreso: x.progreso + Math.max(1, (92 - x.progreso) / 12) } : x))), 400));
    try {
      const r = await fetch("/api/proveedores/extraer-precios", { method: "POST", body: fd });
      const j = await r.json().catch(() => ({}));
      frenar(id);
      if (!r.ok) { actualizar(id, { estado: "error", detalle: j.message ?? "No se pudo leer el contenido." }); return; }
      const items = (j.items ?? []) as { codigo: string | null; colores: string[]; producto: string; unidad: string | null; precio: number | null; precio_venta: number | null; precios_rotulados: boolean; incluye_iva: boolean | null; iva_alicuota: number | null }[];
      if (typeof j.descuentos === "string") setDetectados(j.descuentos);
      if (!items.length) { actualizar(id, { estado: "error", progreso: 100, detalle: "No encontramos productos con precio." }); return; }
      sinFiltros(); setBorrador((b) => [...b, ...items.map((it) => ({ id: crypto.randomUUID(), codigo: it.codigo ?? "", colores: (it.colores ?? []).join(", "), producto: it.producto, unidad: it.unidad ?? "", precio: it.precio == null ? "" : formatPesos(it.precio), iva: "", venta: it.precio_venta, rotulados: it.precios_rotulados, incluye: it.incluye_iva, alicuota: it.iva_alicuota, origen: nombre }))]);
      const faltan = items.filter((it) => it.precio == null).length;
      actualizar(id, { estado: "listo", progreso: 100, detalle: `${items.length} ${items.length === 1 ? "producto detectado" : "productos detectados"}${faltan ? ` · ${faltan} sin precio` : ""}` });
      if (faltan) void avisar(faltan === 1 ? "Hay 1 producto sin precio" : `Hay ${faltan} productos sin precio`, "El archivo no les asigna uno. Quedaron marcados en rojo: cargales el precio a mano o quitalos antes de guardar.");
    } catch {
      frenar(id); actualizar(id, { estado: "error", detalle: "Falló la conexión. Probá de nuevo." });
    }
  }

  const editar = (id: string, c: Partial<Borrador>) => setBorrador((x) => x.map((y) => (y.id === id ? { ...y, ...c } : y)));

  const sinPrecio = (b: { precio: string }) => !(parsePesos(b.precio) > 0);
  const faltantes = borrador.filter(sinPrecio);

  /** Valida lo revisado y lo deja listo para guardar. */
  async function preparar(): Promise<{ filas: FilaNueva[]; descuentos: string | null } | null> {
    const filas = borrador.map((b) => {
      const id = destinoDe(b) || null;
      return { id, renombrar: !!id && b.id_planilla === id, codigo: b.codigo.trim() || null, colores: b.colores.split(",").map((c) => c.trim()).filter(Boolean), producto: b.producto, unidad: b.unidad || null, precio: parsePesos(b.precio), precio_venta_sugerido: b.venta, ...deCodigoIva(ivaDe(b)), origen: b.origen };
    });
    if (faltantes.length) { await avisar("Faltan precios", `${faltantes.length === 1 ? "1 producto no tiene precio" : `${faltantes.length} productos no tienen precio`}. Cargalo a mano o quitalo antes de guardar.`); return null; }
    if (filas.some((f) => !f.producto.trim() || Number.isNaN(f.precio))) { await avisar("Revisá la lista", "Hay productos sin nombre o con un precio inválido. Corregilos o quitalos antes de guardar."); return null; }
    if (filas.some((f) => !f.id && f.incluye_iva == null)) { await avisar("Falta el IVA", "Indicá en cada producto nuevo si el precio ya incluye IVA o hay que sumarlo."); return null; }
    const destinos = filas.flatMap((f) => (f.id ? [f.id] : []));
    if (new Set(destinos).size !== destinos.length) { await avisar("Hay filas repetidas", "Dos filas actualizan el mismo producto. Quitá una o cambiá a qué producto corresponde."); return null; }
    const dudosos = borrador.filter((b) => b.venta != null && !b.rotulados).length;
    if (dudosos && !(await confirmar({ titulo: "Revisá cuál es el precio de compra", mensaje: `${dudosos === 1 ? "1 producto tiene" : `${dudosos} productos tienen`} dos precios y el archivo no dice cuál es cuál. Tomamos como compra el que ves en la columna Precio; el otro queda como venta sugerida.`, confirmar: "Los precios de compra están bien" }))) return null;
    return { filas, descuentos: detectados };
  }
  useImperativeHandle(ref, () => ({ preparar }));

  async function guardar() {
    const listo = await preparar();
    if (!listo) return;
    const { filas } = listo;
    setGuardando(true);
    const r = await guardarPrecios(proveedorId, filas).catch(() => ({ ok: false as const, message: "Falló la conexión. Probá de nuevo.", nuevos: 0, actualizados: 0, sinCambios: 0, sinPermiso: 0 }));
    setGuardando(false);
    if (!r.ok) { await avisar("No se pudo guardar", r.message); recargar(); return; }
    if (listo.descuentos && !(await guardarDescuentos(proveedorId, listo.descuentos, true)).ok) await avisar("No se guardaron los descuentos", "La lista quedó guardada. Cargá la escala a mano.");
    setBorrador([]); setCargas([]); setDetectados(null); sinFiltros(); recargar();
    await avisar("Lista actualizada", `${r.actualizados} actualizados, ${r.nuevos} nuevos, ${r.sinCambios} sin cambios.${r.sinPermiso ? ` ${r.sinPermiso} no se cambiaron: solo un administrador puede modificar precios ya cargados.` : ""}`);
  }

  const marcar = (poner: typeof setElegidos, ids: string[], si: boolean) => poner((x) => { const s = new Set(x); ids.forEach((id) => (si ? s.add(id) : s.delete(id))); return s; });
  const seleccion = (guardados ?? []).filter((g) => elegidos.has(g.id));

  async function borrarElegidos() {
    const filas = seleccion, n = filas.length;
    const ocultos = filas.filter((f) => !coincide(f, q)).length;
    if (!(await confirmar({ titulo: n === 1 ? "¿Eliminar 1 producto?" : `¿Eliminar ${n} productos?`, mensaje: `Se quitan de la lista de precios. No se puede deshacer.${ocultos ? ` Incluye ${ocultos} que la búsqueda no está mostrando.` : ""}`, confirmar: "Eliminar", peligro: true }))) return;
    const r = await eliminarPrecios(proveedorId, filas.map((f) => f.id));
    if (!r.ok) { await avisar("No se pudo eliminar", r.message); recargar(); return; }
    const quedan = (guardados ?? []).filter((g) => !elegidos.has(g.id));
    setElegidos(new Set()); setEditando(null); setHistorial(null);
    if (reducido) { setGuardados(quedan); recargar(); } else setBorrando({ filas, quedan, titulo: n === 1 ? "Eliminado" : "Eliminados" });
  }

  async function borrar(p: Precio) {
    if (!(await confirmar({ titulo: "¿Eliminar este producto?", mensaje: `Se quita "${p.producto}" de la lista de precios.`, confirmar: "Eliminar", peligro: true }))) return;
    const r = await eliminarPrecio(p.id);
    if (!r.ok) await avisar("No se pudo eliminar", r.message); else recargar();
  }

  async function borrarLista() {
    const n = guardados?.length ?? 0;
    if (!(await confirmar({ titulo: "¿Eliminar la lista de precios?", mensaje: `Se quitan ${n === 1 ? "el producto" : `los ${n} productos`} de esta lista. No se puede deshacer. El proveedor, sus documentos y los pedidos ya hechos no se tocan.`, confirmar: "Eliminar lista", peligro: true }))) return;
    const r = await eliminarListaPrecios(proveedorId);
    if (!r.ok) { await avisar("No se pudo eliminar", r.message); return; }
    setEditando(null); setHistorial(null); setQ("");
    if (reducido || !guardados?.length) { setGuardados([]); recargar(); } else setBorrando({ filas: guardados, quedan: [] });
  }

  const visibles = useMemo(() => ordenar((guardados ?? []).filter((g) => coincide(g, q)), orden, (g) => ({ codigo: g.codigo, producto: g.producto, precio: Number(g.precio) })), [guardados, q, orden]);

  function sinFiltros() { setBusqueda({ q: "", ids: null }); setOrdenRevision(null); setMarcados(new Set()); }
  function buscarEnRevision(v: string) {
    setBusqueda({ q: v, ids: v.trim() ? new Set(borrador.filter((b) => coincide({ ...b, precio: 0 }, v)).map((b) => b.id)) : null });
  }
  /** Reordena las filas una sola vez, al tocar el encabezado: mientras se edita no saltan de lugar. */
  function ordenarRevision(o: NonNullable<Orden>) {
    setOrdenRevision(o);
    setBorrador((x) => ordenar(x, o, (b) => ({ codigo: b.codigo, producto: b.producto, precio: sinPrecio(b) ? NaN : parsePesos(b.precio) })));
  }
  const enRevision = borrador.filter((b) => !busqueda.ids || busqueda.ids.has(b.id));

  async function guardarEscala() {
    const r = await guardarDescuentos(proveedorId, editandoDesc ?? "");
    if (!r.ok) { await avisar("No se pudo guardar", r.message); return; }
    setVigentes(editandoDesc?.trim() || null); setEditandoDesc(null);
  }

  return (
    <div className="space-y-6">
      {detectados && (
        <div role="alert" className="rounded-2xl border border-[#c2410c]/40 bg-snow-yellow p-3 text-sm">
          <b className="font-semibold">Se detectaron descuentos escalonados. Un administrador tiene que aplicarlos a mano.</b>
          <p className="mt-1 whitespace-pre-line">{detectados}</p>
          <p className="mt-1 text-xs text-ink-60">Los precios de abajo son los de lista, sin descuento.</p>
        </div>
      )}
      {!detectados && editandoDesc === null && vigentes && (
        <div className="flex flex-wrap items-start gap-2 rounded-2xl bg-snow-yellow p-3 text-sm">
          <div className="mr-auto min-w-0"><b className="font-semibold">Descuentos escalonados (se aplican a mano)</b><p className="whitespace-pre-line break-words">{vigentes}</p></div>
          {admin && <button type="button" onClick={() => setEditandoDesc(vigentes)} className="h-8 rounded-lg bg-white px-3">Editar</button>}
        </div>
      )}
      {admin && editandoDesc === null && !vigentes && !detectados && (
        <button type="button" onClick={() => setEditandoDesc("")} className="flex h-8 items-center gap-1.5 rounded-lg bg-wash px-3 text-sm text-ink-60 hover:text-ink"><Plus className="size-4" /> Anotar descuentos escalonados</button>
      )}
      {editandoDesc !== null && (
        <div className="rounded-2xl border border-line bg-white p-3">
          <label htmlFor="descuentos" className="mb-1.5 block text-sm font-medium">Descuentos escalonados de este proveedor</label>
          <textarea id="descuentos" autoFocus rows={3} maxLength={1000} value={editandoDesc} onChange={(e) => setEditandoDesc(e.target.value)} placeholder={"Desde $100.000, 10%\nDesde $500.000, 20%"} className="w-full rounded-lg border border-line p-3 text-sm outline-none focus:ring-2 focus:ring-ink/20" />
          <p className="text-xs text-ink-40">Dejalo vacío si ya no hace descuentos.</p>
          <div className="mt-2 flex justify-end gap-2">
            <button type="button" onClick={() => setEditandoDesc(null)} className="h-9 rounded-lg px-3 text-ink-60 hover:bg-wash">Cancelar</button>
            <button type="button" onClick={() => void guardarEscala()} className="h-9 rounded-lg bg-ink px-4 text-sm font-medium text-white">Guardar</button>
          </div>
        </div>
      )}
      {puedeEscribir && (
        <ZonaCarga conIA archivos={cargas} onArchivos={(f) => f.forEach(procesar)} onQuitar={(id) => { frenar(id); setCargas((c) => c.filter((x) => x.id !== id)); }}
          accept={ACCEPT} titulo="Arrastrá tu lista de precios" etiquetaProceso="Leyendo con IA…" mensajes={MENSAJES_PRECIOS}
          onTexto={(t) => { if (t) setTexto((x) => (x ? x + "\n" + t : t)); setModoTexto(true); }}
          ayuda="PDF, imagen, Excel o CSV (los pesados se comprimen solos), o pegá texto (por ejemplo un mensaje de WhatsApp). La IA detecta los productos y sus precios para que los revises antes de guardar." />
      )}

      <AnimatePresence>
        {puedeEscribir && modoTexto && (
          <motion.div initial={{ opacity: 0, y: -8, height: 0 }} animate={{ opacity: 1, y: 0, height: "auto" }} exit={{ opacity: 0, y: -8, height: 0 }} className="overflow-hidden">
            <div className="rounded-2xl border border-line bg-white p-3">
              <label htmlFor="texto-precios" className="mb-1.5 flex items-center gap-1.5 text-sm font-medium"><ClipboardPaste className="size-4 text-ink-60" /> Pegá el mensaje con la lista</label>
              <textarea id="texto-precios" autoFocus value={texto} onChange={(e) => setTexto(e.target.value)} rows={7} maxLength={20000}
                placeholder={"Ej: copiá el mensaje de WhatsApp del proveedor y pegalo acá (Ctrl+V).\n\nYerba Playadito 1kg x 4500\nAzúcar Ledesma 1kg $1.250"}
                className="w-full resize-y rounded-lg border border-line bg-white p-3 text-sm outline-none placeholder:text-ink-40 focus:ring-2 focus:ring-ink/20" />
              <div className="mt-2 flex items-center justify-end gap-2">
                <span className="mr-auto text-xs text-ink-40">{texto.length.toLocaleString("es-AR")} / 20.000 caracteres</span>
                <button type="button" onClick={() => { setModoTexto(false); setTexto(""); }} className="h-9 rounded-lg px-3 text-ink-60 hover:bg-wash">Cancelar</button>
                <button type="button" disabled={!texto.trim()} onClick={procesarTexto} className="flex h-9 items-center gap-1.5 rounded-lg bg-ink px-4 text-sm font-medium text-white disabled:opacity-50"><Sparkles className="size-4" /> Analizar con IA</button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>


      <AnimatePresence>
        {borrador.length > 0 && (
          <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 12 }} className="rounded-2xl border border-[#c2410c]/30 bg-[#c2410c]/[.04] p-3">
            {borrador.some((b) => b.venta != null && !b.rotulados) && (
              <p role="alert" className="mb-2 rounded-xl bg-snow-yellow p-3 text-sm"><b className="font-semibold">Hay dos precios por producto y el archivo no dice cuál es cuál.</b> Tomamos el menor como precio de compra. Revisá cada renglón antes de guardar.</p>
            )}
            <div className="mb-2 flex items-center gap-2 px-1">
              <Sparkles className="size-4 text-[#c2410c]" />
              <h3 className="font-semibold">Revisá antes de guardar</h3>
              <span className="text-xs text-ink-40">{borrador.length} {borrador.length === 1 ? "producto" : "productos"} · lo que no está en esta carga no se toca</span>
            </div>
            {!regla.siempreIncluido && (
              <div className="mb-2 flex flex-wrap items-center gap-2 px-1 text-xs"><span className="text-ink-60">Aplicar a todos:</span>
                {OPCIONES_IVA.map(([v, l]) => <button key={v} type="button" onClick={() => setBorrador((x) => x.map((y) => ({ ...y, iva: v })))} className="h-7 rounded-full bg-white px-3 text-ink-60 hover:text-ink">{l}</button>)}
              </div>
            )}
            {faltantes.length > 0 && (
              <div role="alert" className="mb-2 flex flex-wrap items-center gap-2 rounded-2xl border border-[#c0392b]/30 bg-snow-red p-3 text-sm">
                <span className="mr-auto min-w-0"><b className="font-semibold">{faltantes.length === 1 ? "1 producto sin precio." : `${faltantes.length} productos sin precio.`}</b> Cargalo a mano o quitalo para poder guardar.<span className="block break-words text-xs text-ink-60">{faltantes.map((b) => b.producto).join(" · ")}</span></span>
                <button type="button" onClick={() => setBorrador((x) => x.filter((y) => !sinPrecio(y)))} className="h-8 rounded-lg bg-white px-3">Quitar los que no tienen precio</button>
              </div>
            )}
            {borrador.length > 1 && (
              <div className="mb-2 flex flex-wrap items-center gap-2 px-1">
                <Buscador valor={busqueda.q} onChange={buscarEnRevision} className="[&_input]:bg-white" />
                {busqueda.ids && <span role="status" className="text-xs text-ink-60">Mostrando {enRevision.length} de {borrador.length}. Al guardar se guardan los {borrador.length}.</span>}
              </div>
            )}
            {borrador.some((b) => marcados.has(b.id)) && (
              <div className="mb-2 flex items-center gap-2 px-1">
                <button type="button" onClick={() => { setBorrador((x) => x.filter((y) => !marcados.has(y.id))); setMarcados(new Set()); }} className="flex h-8 items-center gap-1.5 rounded-lg bg-[#c0392b] px-3 text-sm font-medium text-white"><Trash2 className="size-4" /> Quitar seleccionados ({borrador.filter((b) => marcados.has(b.id)).length})</button>
                <button type="button" onClick={() => setMarcados(new Set())} className="h-8 rounded-lg px-3 text-sm text-ink-60 hover:bg-white">Desmarcar</button>
              </div>
            )}
            <div className="max-h-72 overflow-auto rounded-xl bg-white">
              <table className="w-full min-w-[640px] table-fixed text-sm">
                <thead className="sticky top-0 bg-white text-left text-xs text-ink-40"><tr><th className="w-9 py-2 pl-3"><Checkbox aria-label="Seleccionar todos" checked={enRevision.length > 0 && enRevision.every((b) => marcados.has(b.id))} onChange={(si) => marcar(setMarcados, enRevision.map((b) => b.id), si)} /></th><Encabezado campo="codigo" etiqueta="Código" orden={ordenRevision} onOrdenar={ordenarRevision} className="w-20 px-1 pl-3" /><Encabezado campo="producto" etiqueta="Producto" orden={ordenRevision} onOrdenar={ordenarRevision} className="px-3" /><th className="w-20 px-1 py-2 font-normal">Colores</th><th className="w-20 px-1 py-2 font-normal">Unidad</th><Encabezado campo="precio" etiqueta="Precio" orden={ordenRevision} onOrdenar={ordenarRevision} className="w-24 px-1" /><th className="w-36 px-1 py-2 font-normal">IVA</th><th className="w-10" /></tr></thead>
                <tbody>
                  {enRevision.map((b) => (
                    <Fragment key={b.id}>
                    <tr className={"border-t border-line" + (sinPrecio(b) ? " bg-snow-red" : "")}>
                      <td className="pl-3"><Checkbox aria-label={`Seleccionar ${b.producto}`} checked={marcados.has(b.id)} onChange={(si) => marcar(setMarcados, [b.id], si)} /></td>
                      <td className="px-1 py-0.5"><input className={celda} defaultValue={b.codigo} placeholder="-" aria-label="Código de producto" onChange={(e) => editar(b.id, { codigo: e.target.value })} /></td>
                      <td className="px-1 py-0.5"><input className={celda} defaultValue={b.producto} aria-label="Producto" onChange={(e) => editar(b.id, { producto: e.target.value })} /></td>
                      <td className="px-1 py-0.5"><input className={celda} defaultValue={b.colores} placeholder="-" aria-label="Colores (separados por coma)" onChange={(e) => editar(b.id, { colores: e.target.value })} /></td>
                      <td className="px-1 py-0.5"><input className={celda} defaultValue={b.unidad} aria-label="Unidad" onChange={(e) => editar(b.id, { unidad: e.target.value })} /></td>
                      <td className="px-1 py-0.5"><InputMask key={`${b.venta}`} mascara="pesos" className={celda + " tabular-nums" + (sinPrecio(b) ? " ring-1 ring-[#c0392b]" : "")} placeholder="Falta" aria-invalid={sinPrecio(b)} defaultValue={b.precio} aria-label="Precio" onChange={(e) => editar(b.id, { precio: e.currentTarget.value })} /></td>
                      <td className="px-1 py-0.5"><Select value={ivaDe(b)} onChange={(v) => editar(b.id, { iva: v })} options={OPCIONES_IVA} placeholder="¿Incluye IVA?" disabled={regla.siempreIncluido} className="h-9 w-full text-xs" aria-label={`IVA de ${b.producto}`} /></td>
                      <td className="px-1"><button type="button" aria-label={`Quitar ${b.producto}`} onClick={() => setBorrador((x) => x.filter((y) => y.id !== b.id))} className="grid size-8 place-items-center rounded-lg text-ink-40 hover:bg-black/5 hover:text-[#c0392b]"><Trash2 className="size-4" /></button></td>
                    </tr>
                    <tr className={sinPrecio(b) ? "bg-snow-red" : undefined}>
                      <td colSpan={8} className="px-3 pb-2">
                        <span className="flex items-center gap-2">
                          {b.venta != null && (
                            <span className="flex items-center gap-2 whitespace-nowrap text-xs tabular-nums">
                              <span className="text-ink-60">Venta sugerida {precioTxt(b.venta)}</span>
                              <button type="button" onClick={() => editar(b.id, { precio: formatPesos(b.venta!), venta: parsePesos(b.precio) || null })} className="rounded-full border border-line px-2.5 py-0.5 text-ink-60 hover:text-ink">Usar como compra</button>
                            </span>
                          )}
                          {!regla.siempreIncluido && ivaDe(b) === "inc" && parsePesos(b.precio) > 0 && <span className="whitespace-nowrap text-xs tabular-nums text-ink-60">Neto sin IVA {precioTxt(sinIva(parsePesos(b.precio), b.alicuota ?? regla.alicuota))}</span>}
                          <span className="text-xs text-ink-40">Al guardar:</span>
                          <span className={"whitespace-nowrap rounded-full px-2 py-0.5 text-xs tabular-nums " + situacion(b).tono}>{situacion(b).texto}</span>
                          {sugerido(b) && <button type="button" onClick={() => editar(b.id, { destino: sugerido(b)!.id })} className="rounded-full border border-[#c2410c]/40 px-2.5 py-0.5 text-xs text-[#c2410c] hover:bg-[#c2410c]/10">¿Es «{sugerido(b)!.producto}»? Actualizar ese</button>}
                          {!!guardados?.length && <Select value={destinoDe(b)} onChange={(v) => editar(b.id, { destino: v })} options={guardados.map((g) => [g.id, `${g.producto}${g.unidad ? ` (${g.unidad})` : ""}`] as const)} placeholder="Agregar como nuevo" className="ml-auto h-8 w-72 text-xs" aria-label={`Qué producto actualiza ${b.producto}`} />}
                        </span>
                      </td>
                    </tr>
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-3 flex justify-end gap-2">
              <button type="button" onClick={() => { setBorrador([]); setCargas([]); setDetectados(null); sinFiltros(); }} className="h-10 rounded-lg px-4 text-ink-60 hover:bg-white">Descartar</button>
              {!proveedorId ? <p className="self-center text-sm text-ink-60">Se guardan al tocar «Crear proveedor».</p> : <button type="button" disabled={guardando || guardados === null} onClick={guardar} className="h-10 rounded-lg bg-ink px-5 font-medium text-white disabled:opacity-60">{guardando ? "Guardando…" : `Guardar ${borrador.length} ${borrador.length === 1 ? "producto" : "productos"}`}</button>}
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      <section>
        <div className="flex-wrap mb-2 flex items-center gap-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-40">Lista vigente{usd ? " en dólares" : ""}{guardados ? ` · ${guardados.length}` : ""}</h3>
          {!borrando && !!guardados?.length && <button type="button" onClick={() => descargarPlanilla(guardados, regla).catch(() => avisar("No se pudo descargar", "Probá de nuevo."))} className="ml-auto flex h-8 items-center gap-1.5 rounded-lg bg-wash px-3 text-sm text-ink-60 hover:text-ink"><Download className="size-4" /> Descargar Excel</button>}
          {!borrando && admin && <button type="button" onClick={() => setEditando("nuevo")} className="flex h-8 items-center gap-1.5 rounded-lg bg-wash px-3 text-sm text-ink-60 hover:text-ink"><Plus className="size-4" /> Agregar a mano</button>}
          {!borrando && admin && !!guardados?.length && <button type="button" onClick={() => void borrarLista()} className="flex h-8 items-center gap-1.5 rounded-lg bg-wash px-3 text-sm text-[#c0392b] hover:bg-[#c0392b]/10"><Trash2 className="size-4" /> Eliminar lista de precios</button>}
          {!borrando && (guardados?.length ?? 0) > 1 && <Buscador valor={q} onChange={setQ} className="ml-auto" />}
        </div>
        {sinConfirmar > 0 && (
          <div className="mb-2 flex flex-wrap items-center gap-2 rounded-2xl bg-snow-yellow p-3 text-sm">
            <span className="mr-auto">{sinConfirmar} {sinConfirmar === 1 ? "precio sin confirmar" : "precios sin confirmar"}: ¿incluyen IVA? Hasta entonces los pedidos los toman como precio final.</span>
            {admin && <><button type="button" onClick={() => marcarLista(true)} className="h-8 rounded-lg bg-white px-3">Ya incluyen IVA</button><button type="button" onClick={() => marcarLista(false)} className="h-8 rounded-lg bg-white px-3">Sumar IVA {regla.alicuota.toLocaleString("es-AR")}%</button></>}
          </div>
        )}
        {distintos > 0 && (
          <div role="alert" className="mb-2 flex flex-wrap items-center gap-2 rounded-2xl bg-snow-yellow p-3 text-sm">
            <span className="mr-auto">La ficha dice que este proveedor pasa los precios <b className="font-semibold">{habitual ? "con IVA incluido" : "sin IVA"}</b>, pero {distintos === 1 ? "1 precio está" : `${distintos} precios están`} como {habitual ? "«+ IVA»" : "«IVA incluido»"}.</span>
            {admin ? <button type="button" onClick={() => void igualarFicha()} className="h-8 rounded-lg bg-white px-3">Usar lo que dice la ficha</button> : <span className="text-xs">Pedile a un administrador que lo corrija.</span>}
          </div>
        )}
        {!borrando && seleccion.length > 0 && (
          <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="mb-2 flex flex-wrap items-center gap-2 rounded-2xl bg-wash p-2 text-sm">
            <span className="mr-auto pl-2" role="status">{seleccion.length} {seleccion.length === 1 ? "seleccionado" : "seleccionados"}</span>
            <button type="button" onClick={() => setElegidos(new Set())} className="h-8 rounded-lg px-3 text-ink-60 hover:bg-white">Desmarcar</button>
            <button type="button" onClick={() => void borrarElegidos()} className="flex h-8 items-center gap-1.5 rounded-lg bg-[#c0392b] px-3 font-medium text-white"><Trash2 className="size-4" /> Eliminar seleccionados</button>
          </motion.div>
        )}
        {editando === "nuevo" && <div className="mb-2 rounded-2xl border border-line bg-white p-3"><FilaEdicion proveedorId={proveedorId} regla={regla} onFin={terminarEdicion} /></div>}
        {borrando ? <BorradoLista titulo={borrando.titulo} total={borrando.filas.length} filas={borrando.filas.slice(0, 6).map((g) => ({ id: g.id, producto: g.producto, precio: precioTxt(g.precio) }))} onFin={() => { setGuardados(borrando.quedan); setBorrando(null); recargar(); }} />
          : guardados === null ? <p className="py-8 text-center text-ink-40">Cargando…</p>
          : guardados.length === 0 ? (
            <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="grid place-items-center rounded-2xl bg-wash px-6 py-10 text-center"><div><Tag className="mx-auto mb-2 size-7 text-ink-40" strokeWidth={1.5} /><p className="font-semibold">Todavía no hay precios cargados</p><p className="text-ink-40">Subí la lista del proveedor y la IA arma el listado.</p></div></motion.div>
          ) : (
            <div className="max-h-[360px] overflow-auto rounded-2xl bg-wash p-1">
              <table className="w-full text-sm">
                <thead className="sticky top-0 z-10 bg-wash text-left text-xs text-ink-40">
                  <tr>
                    {puedeEscribir && <th className="w-9 py-2 pl-3"><Checkbox aria-label="Seleccionar todos" checked={visibles.length > 0 && visibles.every((g) => elegidos.has(g.id))} onChange={(si) => marcar(setElegidos, visibles.map((g) => g.id), si)} /></th>}
                    <Encabezado campo="codigo" etiqueta="Código" orden={orden} onOrdenar={setOrden} className="px-3" />
                    <Encabezado campo="producto" etiqueta="Producto" orden={orden} onOrdenar={setOrden} className="px-3" />
                    <th className="px-3 py-2 font-normal">Unidad</th>
                    <Encabezado campo="precio" etiqueta="Precio" orden={orden} onOrdenar={setOrden} className="px-3 text-right" derecha />
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {visibles.map((g) => editando === g.id ? (
                    <tr key={g.id} className="border-b border-line bg-white last:border-0"><td colSpan={6} className="p-3"><FilaEdicion proveedorId={proveedorId} regla={regla} precio={g} onFin={terminarEdicion} /></td></tr>
                  ) : (
                    <Fragment key={g.id}>
                      <tr className="border-b border-line last:border-0">
                        {puedeEscribir && <td className="w-9 pl-3"><Checkbox aria-label={`Seleccionar ${g.producto}`} checked={elegidos.has(g.id)} onChange={(si) => marcar(setElegidos, [g.id], si)} /></td>}
                        <td className="w-28 px-3 py-2.5 text-ink-60 tabular-nums">{g.codigo ?? "-"}</td>
                        <td className="px-3 py-2.5"><b className="font-medium">{g.producto}</b>{g.colores.length > 0 && <span className="block text-xs text-ink-40">Colores: {g.colores.join(", ")}</span>}{g.origen && <span className="block text-xs text-ink-40">de {g.origen}</span>}</td>
                        <td className="px-3 py-2.5 text-ink-60">{g.unidad ?? "—"}</td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right font-medium tabular-nums">{precioTxt(g.precio)}{g.precio_venta_sugerido != null && <span className="block text-xs font-normal text-ink-40">venta sugerida {precioTxt(g.precio_venta_sugerido)}</span>}<span className="block text-xs font-normal text-ink-40">{estadoIva(g, regla).incluido == null ? "IVA sin confirmar" : estadoIva(g, regla).incluido ? "IVA incluido" : "+ IVA"}</span></td>
                        <td className="w-28 px-1"><span className="flex justify-end">
                          <Tooltip texto="Cambios de precio"><button type="button" aria-label={`Cambios de precio de ${g.producto}`} aria-expanded={historial === g.id} onClick={() => setHistorial(historial === g.id ? null : g.id)} className="grid size-8 place-items-center rounded-lg text-ink-40 hover:bg-black/5 hover:text-ink"><History className="size-4" /></button></Tooltip>
                          {admin && <Tooltip texto="Editar precio"><button type="button" aria-label={`Editar ${g.producto}`} onClick={() => setEditando(g.id)} className="grid size-8 place-items-center rounded-lg text-ink-40 hover:bg-black/5 hover:text-ink"><Pencil className="size-4" /></button></Tooltip>}
                          {puedeEscribir && <Tooltip texto="Eliminar producto"><button type="button" aria-label={`Eliminar ${g.producto}`} onClick={() => borrar(g)} className="grid size-8 place-items-center rounded-lg text-ink-40 hover:bg-black/5 hover:text-[#c0392b]"><Trash2 className="size-4" /></button></Tooltip>}
                        </span></td>
                      </tr>
                      {historial === g.id && <tr className="border-b border-line bg-white"><td colSpan={6} className="px-3 py-2"><FilaHistorial precioId={g.id} version={g.precio} /></td></tr>}
                    </Fragment>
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
