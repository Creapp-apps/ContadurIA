"use client";
import { startTransition, useActionState } from "react";
import { guardarProveedor, type FormState } from "@/app/(app)/proveedores/actions";
import { CONDICIONES_IVA, TIPOS } from "@/lib/proveedor-schema";
import type { CampoExtra, Fila } from "./proveedores-view";

const base = "h-10 w-full rounded-lg border border-line bg-white px-3 outline-none transition-shadow placeholder:text-ink-40 focus:ring-2 focus:ring-ink/20";

function Campo({ name, label, errors, defaultValue, ...rest }:
  { name: string; label: string; errors?: Record<string, string>; defaultValue?: string | number | null } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "defaultValue" | "name">) {
  const err = errors?.[name];
  return (
    <div>
      <label htmlFor={name} className="mb-1 block text-xs text-ink-60">{label}</label>
      <input id={name} name={name} defaultValue={defaultValue ?? ""} aria-invalid={!!err} aria-describedby={err ? `${name}-err` : undefined}
        className={base + (err ? " border-[#c0392b]" : "")} {...rest} />
      {err && <p id={`${name}-err`} className="mt-1 text-xs text-[#c0392b]">{err}</p>}
    </div>
  );
}

function Selector({ name, label, opciones, defaultValue }: { name: string; label: string; opciones: readonly (readonly [string, string])[]; defaultValue?: string | null }) {
  return (
    <div>
      <label htmlFor={name} className="mb-1 block text-xs text-ink-60">{label}</label>
      <select id={name} name={name} defaultValue={defaultValue ?? ""} className={base}>
        <option value="">Sin definir</option>
        {opciones.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </div>
  );
}

export function ProveedorForm({ proveedor, campos, onDone, onCancel }: { proveedor: Fila | null; campos: CampoExtra[]; onDone: () => void; onCancel: () => void }) {
  const [state, action, pending] = useActionState(async (prev: FormState, fd: FormData) => {
    const r = await guardarProveedor(prev, fd);
    if (r.ok) onDone();
    return r;
  }, {});
  const e = state.errors, p = proveedor;

  return (
    <form
      onSubmit={(ev) => {
        // Sin action={}: React 19 vaciaría el formulario tras un envío con errores.
        ev.preventDefault();
        const fd = new FormData(ev.currentTarget);
        startTransition(() => action(fd));
      }}
      className="flex min-h-0 flex-1 flex-col"
    >
      {p && <input type="hidden" name="id" value={p.id} />}
      <div className="flex-1 space-y-6 overflow-auto px-6 pb-6">
        <section className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-40">Datos generales</h3>
          <Campo name="nombre" label="Proveedor *" errors={e} defaultValue={p?.nombre} required autoFocus />
          <div className="grid grid-cols-2 gap-3">
            <Campo name="nombre_contacto" label="Nombre del contacto" errors={e} defaultValue={p?.nombre_contacto} />
            <Campo name="cuit" label="CUIT" errors={e} defaultValue={p?.cuit} placeholder="30-12345678-9" inputMode="numeric" />
            <Selector name="tipo" label="Tipo de proveedor" opciones={TIPOS} defaultValue={p?.tipo} />
            <Selector name="condicion_iva" label="Condición frente al IVA" opciones={CONDICIONES_IVA} defaultValue={p?.condicion_iva} />
            <Campo name="rubro" label="Rubro" errors={e} defaultValue={p?.rubro} />
            <Campo name="telefono" label="Teléfono" errors={e} defaultValue={p?.telefono} placeholder="11 5555-1234" />
            <Campo name="email" label="Correo electrónico" errors={e} defaultValue={p?.email} type="email" />
            <Campo name="pagina_web" label="Página web" errors={e} defaultValue={p?.pagina_web} />
            <Campo name="direccion" label="Dirección" errors={e} defaultValue={p?.direccion} />
            <Campo name="ciudad" label="Ciudad" errors={e} defaultValue={p?.ciudad} />
            <Campo name="provincia" label="Provincia" errors={e} defaultValue={p?.provincia} />
            <Campo name="codigo_postal" label="Código postal" errors={e} defaultValue={p?.codigo_postal} />
          </div>
        </section>
        <section className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-40">Condiciones comerciales</h3>
          <div className="grid grid-cols-2 gap-3">
            <Campo name="compra_minima" label="Compra mínima ($)" errors={e} defaultValue={p?.compra_minima} inputMode="decimal" />
            <Campo name="plazo_entrega_dias" label="Plazo de entrega (días)" errors={e} defaultValue={p?.plazo_entrega_dias} inputMode="numeric" />
            <Campo name="condicion_pago" label="Condición de pago" errors={e} defaultValue={p?.condicion_pago} placeholder="Contado, 30 días…" />
            <Campo name="plazo_pago_dias" label="Plazo de pago (días)" errors={e} defaultValue={p?.plazo_pago_dias} inputMode="numeric" />
            <Campo name="medio_pago" label="Medio de pago" errors={e} defaultValue={p?.medio_pago} />
            <Campo name="condiciones_envio" label="Condiciones de envío" errors={e} defaultValue={p?.condiciones_envio} />
          </div>
          <div>
            <label htmlFor="observaciones" className="mb-1 block text-xs text-ink-60">Observaciones</label>
            <textarea id="observaciones" name="observaciones" rows={3} defaultValue={p?.observaciones ?? ""} className={base + " h-auto py-2"} />
          </div>
        </section>
        {campos.length > 0 && (
          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-40">Campos propios</h3>
            <div className="grid grid-cols-2 gap-3">
              {campos.map((c) => {
                const actual = (p?.campos_extra as Record<string, unknown> | null)?.[c.clave];
                const name = `x_${c.clave}`;
                return c.tipo_dato === "booleano" ? (
                  <label key={c.clave} className="flex items-center gap-2 pt-6"><input type="checkbox" name={name} defaultChecked={actual === true} /> {c.etiqueta}</label>
                ) : (
                  <Campo key={c.clave} name={name} label={c.etiqueta + (c.obligatorio ? " *" : "")} errors={e} defaultValue={actual == null ? "" : String(actual)}
                    type={c.tipo_dato === "fecha" ? "date" : "text"} inputMode={c.tipo_dato === "entero" ? "numeric" : c.tipo_dato === "decimal" ? "decimal" : undefined} required={c.obligatorio} />
                );
              })}
            </div>
          </section>
        )}
      </div>
      <div className="flex items-center gap-3 border-t border-line px-6 py-4">
        {state.message && <p role="alert" className="mr-auto text-xs text-[#c0392b]">{state.message}</p>}
        <button type="button" onClick={onCancel} className="ml-auto h-10 rounded-lg px-4 text-ink-60 transition-colors hover:bg-wash">Cancelar</button>
        <button type="submit" disabled={pending} className="h-10 rounded-lg bg-ink px-5 font-medium text-white disabled:opacity-60">
          {pending ? "Guardando…" : p ? "Guardar cambios" : "Crear proveedor"}
        </button>
      </div>
    </form>
  );
}
