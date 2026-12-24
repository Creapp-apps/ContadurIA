"use client";
import { AnimatePresence, Reorder, motion, useDragControls } from "motion/react";
import { Eye, EyeOff, GripVertical, Pencil, Plus, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { actualizarCampo, alternarCampo, configurarFijo, crearCampo, eliminarCampo, reordenarCampos } from "@/app/(app)/configuracion/actions";
import { Drawer } from "@/components/ui/drawer";
import { useAccion } from "./use-accion";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, SelectField, TextArea } from "@/components/ui/fields";
import { Badge, btnGhost, btnPrimary } from "@/components/ui/page";
import { FIJOS_PROVEEDOR, SECCIONES_FIJAS, normalizarGrupo, seccionDeGrupo, type CampoDef, type FijoCfg } from "@/lib/campos";

export type CampoCfg = CampoDef & { id: string; activo: boolean };
const TIPOS = [["texto", "Texto"], ["lista", "Lista desplegable"], ["entero", "Número entero"], ["decimal", "Número decimal"], ["fecha", "Fecha"], ["booleano", "Sí / No"]] as const;
const tipoLabel = (t: string) => TIPOS.find(([k]) => k === t)?.[1] ?? t;
const NUEVA = "__nueva";

type Run = (fn: () => Promise<{ ok: boolean; error?: string }>, msg?: string, ok?: () => void) => void;

function FilaCampo({ c, esAdmin, pending, run, onEditar, onQuitar, onSoltar }: { c: CampoCfg; esAdmin: boolean; pending: boolean; run: Run; onEditar: () => void; onQuitar: () => void; onSoltar: () => void }) {
  const controles = useDragControls();
  return (
    <Reorder.Item value={c.id} dragListener={false} onDragEnd={onSoltar} dragControls={controles} layout transition={{ type: "spring", stiffness: 420, damping: 34 }}
      initial={{ opacity: 0, x: -40, scale: 0.95 }} animate={{ opacity: 1, x: 0, scale: 1, transition: { type: "spring", stiffness: 420, damping: 20 } }} exit={{ opacity: 0, x: 110, scale: 0.94, transition: { duration: 0.3, ease: [0.4, 0, 0.9, 0.5] } }}
      whileDrag={{ scale: 1.02, boxShadow: "0 14px 36px rgba(28,25,23,.18)", zIndex: 10 }}
      className="flex items-center gap-2 rounded-xl bg-white px-2 py-2 shadow-[0_0_0_1px_rgba(0,0,0,.05)]">
      {esAdmin && <button type="button" aria-label={`Mover ${c.etiqueta}`} onPointerDown={(e) => controles.start(e)} className="grid size-7 flex-none cursor-grab touch-none place-items-center rounded-md text-ink-40 hover:bg-wash active:cursor-grabbing"><GripVertical className="size-4" /></button>}
      <span className="min-w-0 flex-1">
        <b className={`block truncate font-medium ${c.activo ? "" : "text-ink-40 line-through"}`}>{c.etiqueta}</b>
        <span className="block truncate text-xs text-ink-40">
          {tipoLabel(c.tipo_dato)}{c.tipo_dato === "lista" && ` · ${c.opciones.length} opciones`} · {seccionDeGrupo(c.grupo)}{c.obligatorio ? " · obligatorio" : ""}
        </span>
      </span>
      {esAdmin && (
        <>
          <Checkbox className="items-center gap-1.5 text-xs text-ink-60" checked={c.activo} disabled={pending} onChange={(v) => run(() => alternarCampo(c.id, v))} label="Activo" />
          <button type="button" aria-label={`Editar ${c.etiqueta}`} onClick={onEditar} className="grid size-8 place-items-center rounded-lg text-ink-60 hover:bg-wash"><Pencil className="size-4" /></button>
          <button type="button" aria-label={`Quitar ${c.etiqueta}`} onClick={onQuitar} className="grid size-8 place-items-center rounded-lg text-ink-60 hover:bg-snow-red"><Trash2 className="size-4" /></button>
        </>
      )}
    </Reorder.Item>
  );
}

function FormularioCampo({ campo, secciones, pending, onSubmit, onCancel }: { campo: CampoCfg | null; secciones: string[]; pending: boolean; onSubmit: (v: Parameters<typeof crearCampo>[0]) => void; onCancel: () => void }) {
  const [tipo, setTipo] = useState(campo?.tipo_dato ?? "texto");
  const [seccion, setSeccion] = useState(campo ? seccionDeGrupo(campo.grupo) : "Condiciones comerciales");
  return (
    <form className="flex min-h-0 flex-1 flex-col" onSubmit={(e) => {
      e.preventDefault();
      const f = new FormData(e.currentTarget);
      const sec = seccion === NUEVA ? String(f.get("seccion_nueva") ?? "") : seccion;
      onSubmit({ etiqueta: String(f.get("etiqueta")), tipo_dato: tipo, obligatorio: f.get("obligatorio") === "on", grupo: normalizarGrupo(sec), opciones: String(f.get("opciones") ?? "").split("\n") });
    }}>
      <div className="flex-1 space-y-3 overflow-auto px-6 pb-6">
        <Field name="etiqueta" label="Nombre del campo" placeholder="Ej: Entrega lista de precios" defaultValue={campo?.etiqueta} required autoFocus />
        <SelectField name="tipo_dato" label="Tipo de dato" options={TIPOS} placeholder={null} value={tipo} onChange={setTipo} disabled={!!campo} />
        {campo && <p className="-mt-2 text-xs text-ink-40">El tipo no se puede cambiar una vez creado el campo.</p>}
        <AnimatePresence initial={false}>
          {tipo === "lista" && (
            <motion.div key="op" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
              <TextArea name="opciones" label="Opciones (una por línea)" placeholder={"Sí\nNo"} defaultValue={campo?.opciones.join("\n")} rows={5} />
              <p className="mt-1 text-xs text-ink-40">Mínimo dos. Si sacás una que ya se usó, el dato guardado se conserva.</p>
            </motion.div>
          )}
        </AnimatePresence>
        <SelectField name="seccion" label="Sección del formulario" options={[...secciones.map((s) => [s, s] as const), [NUEVA, "Crear una sección nueva…"] as const]} placeholder={null} value={seccion} onChange={setSeccion} />
        {seccion === NUEVA && <Field name="seccion_nueva" label="Nombre de la sección nueva" placeholder="Ej: Datos bancarios" required />}
        <Checkbox className="items-center pt-1 text-ink-60" name="obligatorio" defaultChecked={campo?.obligatorio} label="Obligatorio" />
      </div>
      <div className="flex items-center gap-3 border-t border-line px-6 py-4">
        <button type="button" onClick={onCancel} className={`${btnGhost} ml-auto`}>Cancelar</button>
        <button disabled={pending} className={btnPrimary}>{pending ? "Guardando…" : campo ? "Guardar cambios" : "Crear campo"}</button>
      </div>
    </form>
  );
}

export function CamposProveedor({ campos, fijos, esAdmin, pending, run }: { campos: CampoCfg[]; fijos: FijoCfg[]; esAdmin: boolean; pending: boolean; run: Run }) {
  const firma = campos.map((c) => c.id).join(",");
  const [prevFirma, setPrevFirma] = useState(firma);
  const [ids, setIds] = useState(campos.map((c) => c.id));
  if (firma !== prevFirma) { setPrevFirma(firma); setIds(campos.map((c) => c.id)); }
  const porId = new Map(campos.map((c) => [c.id, c]));
  const [modal, setModal] = useState<{ abierto: boolean; campo: CampoCfg | null }>({ abierto: false, campo: null });
  const [quitar, setQuitar] = useState<CampoCfg | null>(null);
  const [renombrando, setRenombrando] = useState<string | null>(null);
  const [, start] = useTransition();
  const cfg = new Map(fijos.map((f) => [f.clave, f]));
  const secciones = [...SECCIONES_FIJAS, ...new Set(campos.map((c) => seccionDeGrupo(c.grupo)).filter((g) => !(SECCIONES_FIJAS as readonly string[]).includes(g)))];

  const guardarOrden = () => { if (ids.join(",") !== firma) start(async () => { await reordenarCampos(ids); }); };
  const cerrarModal = () => setModal((m) => ({ ...m, abierto: false }));

  return (
    <>
      <div className="grid grid-cols-2 items-start gap-4">
        <section className="rounded-card bg-wash p-5">
          <div className="mb-1 flex items-center gap-3">
            <h2 className="font-semibold">Campos propios</h2>
            {esAdmin && <button type="button" onClick={() => setModal({ abierto: true, campo: null })} className={`${btnPrimary} ml-auto`}><Plus className="size-4" /> Nuevo campo</button>}
          </div>
          <p className="mb-3 text-ink-40">Agregá los datos que tu negocio necesita en la ficha del proveedor. Arrastralos para cambiar el orden.</p>
          {campos.length === 0 && <p className="rounded-xl bg-white px-4 py-6 text-center text-ink-40">Todavía no creaste campos propios.</p>}
          <Reorder.Group axis="y" values={ids} onReorder={setIds} className="space-y-1.5">
            <AnimatePresence initial={false}>
            {ids.map((id) => { const c = porId.get(id); return c && <FilaCampo key={id} c={c} esAdmin={esAdmin} pending={pending} run={run} onEditar={() => setModal({ abierto: true, campo: c })} onQuitar={() => setQuitar(c)} onSoltar={guardarOrden} />; })}
            </AnimatePresence>
          </Reorder.Group>
        </section>

        <section className="rounded-card bg-wash p-5">
          <h2 className="mb-1 font-semibold">Campos del sistema</h2>
          <p className="mb-3 text-ink-40">Los que vienen con ContadurIA. Podés cambiarles el nombre u ocultar los que no uses; los datos ya cargados se conservan.</p>
          {SECCIONES_FIJAS.map((sec) => (
            <div key={sec} className="mb-3">
              <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-ink-40">{sec}</h3>
              <ul className="space-y-1">
                {FIJOS_PROVEEDOR.filter((f) => f.seccion === sec).map((f) => {
                  const c = cfg.get(f.clave); const oculto = c?.oculto === true; const nombre = c?.etiqueta || f.etiqueta;
                  return (
                    <li key={f.clave} className="flex items-center gap-2 rounded-lg bg-white px-3 py-1.5 shadow-[0_0_0_1px_rgba(0,0,0,.05)]">
                      {renombrando === f.clave ? (
                        <input autoFocus defaultValue={nombre} aria-label={`Nombre de ${f.etiqueta}`} className="h-8 min-w-0 flex-1 rounded-md border border-line px-2 outline-none focus:ring-2 focus:ring-ink/20"
                          onKeyDown={(e) => { if (e.key === "Escape") setRenombrando(null); if (e.key === "Enter") { const v = e.currentTarget.value; setRenombrando(null); run(() => configurarFijo(f.clave, v, oculto), "Nombre actualizado."); } }}
                          onBlur={() => setRenombrando(null)} />
                      ) : (
                        <span className={`min-w-0 flex-1 truncate ${oculto ? "text-ink-40 line-through" : ""}`}>{nombre}{c?.etiqueta && <span className="ml-2 text-xs text-ink-40">(era «{f.etiqueta}»)</span>}</span>
                      )}
                      {!f.ocultable && <Badge tone="gray">Imprescindible</Badge>}
                      {esAdmin && (
                        <>
                          <button type="button" aria-label={`Renombrar ${f.etiqueta}`} onClick={() => setRenombrando(f.clave)} className="grid size-7 place-items-center rounded-md text-ink-60 hover:bg-wash"><Pencil className="size-3.5" /></button>
                          {f.ocultable && <button type="button" aria-label={oculto ? `Mostrar ${f.etiqueta}` : `Ocultar ${f.etiqueta}`} disabled={pending} onClick={() => run(() => configurarFijo(f.clave, c?.etiqueta ?? null, !oculto), oculto ? "Campo visible." : "Campo oculto.")} className="grid size-7 place-items-center rounded-md text-ink-60 hover:bg-wash">{oculto ? <EyeOff className="size-4" /> : <Eye className="size-4" />}</button>}
                        </>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </section>
      </div>

      <Drawer open={modal.abierto} onClose={cerrarModal} title={modal.campo ? "Editar campo" : "Nuevo campo"} subtitle={modal.campo?.etiqueta} width={480}>
        {modal.abierto && (
          <FormularioCampo key={modal.campo?.id ?? "nuevo"} campo={modal.campo} secciones={secciones} pending={pending} onCancel={cerrarModal}
            onSubmit={(v) => run(() => (modal.campo ? actualizarCampo(modal.campo.id, v) : crearCampo(v)), modal.campo ? "Campo actualizado." : "Campo creado.", cerrarModal)} />
        )}
      </Drawer>

      <Drawer open={!!quitar} onClose={() => setQuitar(null)} title="Quitar campo" subtitle={quitar?.etiqueta} width={440}>
        <div className="space-y-4 px-6 pb-6">
          <p>Se borra el campo <b>{quitar?.etiqueta}</b> y también los valores que ya cargaste en cada proveedor. No se puede deshacer.</p>
          <p className="text-ink-40">Si solo querés dejar de usarlo por ahora, desactivalo: los datos quedan guardados.</p>
        </div>
        <div className="flex items-center gap-3 border-t border-line px-6 py-4">
          <button type="button" onClick={() => setQuitar(null)} className={`${btnGhost} ml-auto`}>Cancelar</button>
          <button type="button" disabled={pending} onClick={() => quitar && run(() => eliminarCampo(quitar.id), "Campo quitado.", () => setQuitar(null))} className="h-10 rounded-lg bg-[#c0392b] px-5 font-medium text-white disabled:opacity-60">Quitar para siempre</button>
        </div>
      </Drawer>
    </>
  );
}

// Sección completa con su aviso de resultado y un título; la usa /configuracion/proveedores.
export function CamposProveedorSection({ campos, fijos, esAdmin }: { campos: CampoCfg[]; fijos: FijoCfg[]; esAdmin: boolean }) {
  const { pending, run, aviso } = useAccion();
  return (
    <>
      {aviso}
      <div>
        <h2 className="text-lg font-semibold">Formulario de proveedores</h2>
        <p className="text-ink-40">Elegí qué datos se piden y cómo se llaman. Los cambios se ven al instante en la ficha del proveedor.</p>
      </div>
      <CamposProveedor campos={campos} fijos={fijos} esAdmin={esAdmin} pending={pending} run={run} />
    </>
  );
}
