"use client";
import { TriangleAlert } from "lucide-react";
import { startTransition, useActionState, useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { InputMask } from "@/components/ui/input-mask";
import { Select } from "@/components/ui/select";
import { MASCARAS, type Mascara } from "@/lib/mascaras";
import { guardarProveedor, type FormState } from "@/app/(app)/proveedores/actions";
import { FIJOS_PROVEEDOR, GRUPO_DEFECTO, SECCIONES_FIJAS, seccionDeGrupo, type CampoDef, type FijoCfg } from "@/lib/campos";
import { CONDICIONES_IVA, TIPOS } from "@/lib/proveedor-schema";
import type { Fila } from "./proveedores-view";

const MSG_ERROR = "Error al guardar. Por favor revisá la información que está mal.";
const ROJO = " border-[#c0392b] bg-[#c0392b]/[.04] ring-2 ring-[#c0392b]/25";
const baseSinAncho = "h-10 rounded-lg border border-line bg-white px-3 outline-none transition-shadow placeholder:text-ink-40 focus:ring-2 focus:ring-ink/20";

function MensajeError({ id, children }: { id?: string; children: React.ReactNode }) {
  return (
    <p id={id} role="alert" className="mt-1.5 flex items-start gap-1.5 rounded-md bg-[#c0392b]/10 px-2 py-1.5 text-xs font-medium text-[#c0392b]">
      <TriangleAlert className="mt-px size-3.5 flex-none" /> <span>{children}</span>
    </p>
  );
}

// Validación previa al guardado (la misma que corre el servidor): si algo falla, no se envía.
const MASCARA_DE: Record<string, Mascara> = { cuit: "cuit", email: "email", codigo_postal: "cp", pagina_web: "url" };
function validarTelefono(car: string, num: string): string | null {
  if (!car && !num) return null;
  if (car.length < 2) return "Falta la característica (2 a 4 dígitos, sin el 0).";
  if (num.length < 6) return "Falta el número (6 a 8 dígitos, sin el 15).";
  if (car.length + num.length !== 10) return "Característica + número deben sumar 10 dígitos (sin 0 ni 15).";
  return null;
}
function validarFormulario(fd: FormData): Record<string, string> {
  const errs: Record<string, string> = {};
  if (!String(fd.get("nombre") ?? "").trim()) errs.nombre = "El nombre del proveedor es obligatorio.";
  for (const [campo, m] of Object.entries(MASCARA_DE)) {
    if (!fd.has(campo)) continue;
    const msg = MASCARAS[m].validar?.(String(fd.get(campo) ?? ""));
    if (msg) errs[campo] = msg;
  }
  if (fd.has("telefono")) {
    const [car = "", num = ""] = String(fd.get("telefono") ?? "").split(" ");
    const msg = validarTelefono(car, num);
    if (msg) errs.telefono = msg;
  }
  return errs;
}

const base = "h-10 w-full rounded-lg border border-line bg-white px-3 outline-none transition-shadow placeholder:text-ink-40 focus:ring-2 focus:ring-ink/20";

function Campo({ name, label, errors, defaultValue, className, mascara, ...rest }:
  { name: string; label: string; errors?: Record<string, string>; defaultValue?: string | number | null; mascara?: Mascara } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "defaultValue" | "name">) {
  const err = errors?.[name];
  const def = mascara ? MASCARAS[mascara] : null;
  const [local, setLocal] = useState<string | null>(null);
  const mensaje = err ?? local;
  return (
    <div className={className}>
      <label htmlFor={name} className="mb-1 block text-xs text-ink-60">{label}</label>
      {mascara ? (
        <InputMask mascara={mascara} id={name} name={name} defaultValue={defaultValue ?? ""} aria-invalid={!!mensaje} aria-describedby={mensaje ? `${name}-err` : undefined}
          className={base + (mensaje ? ROJO : "")} {...rest}
          onChange={(e) => { const v = e.currentTarget.value; setLocal(def?.completo?.(v) ? def.validar?.(v) ?? null : null); rest.onChange?.(e); }}
          onBlur={(e) => { setLocal(def?.validar?.(e.currentTarget.value) ?? null); rest.onBlur?.(e); }} />
      ) : (
        <input id={name} name={name} defaultValue={defaultValue ?? ""} aria-invalid={!!err} aria-describedby={err ? `${name}-err` : undefined}
          className={base + (err ? ROJO : "")} {...rest} />
      )}
      {mensaje && <MensajeError id={`${name}-err`}>{mensaje}</MensajeError>}
    </div>
  );
}

/** Teléfono en dos cajas: característica + número. Se guarda junto en un solo campo "carac número". */
function dividirTelefono(t: string | null | undefined): [string, string] {
  if (!t) return ["", ""];
  const partes = t.trim().split(/[\s-]+/).filter(Boolean);
  if (partes.length >= 2 && /^\(?0?\d{2,4}\)?$/.test(partes[0])) return [partes[0].replace(/\D/g, "").replace(/^0/, ""), partes.slice(1).join("").replace(/\D/g, "")];
  const d = t.replace(/\D/g, "").replace(/^0/, "");
  const n = d.startsWith("11") ? 2 : 3;
  return [d.slice(0, n), d.slice(n)];
}

function CampoTelefono({ name, label, errors, defaultValue, className }: { name: string; label: string; errors?: Record<string, string>; defaultValue?: string | null; className?: string }) {
  const [ini] = useState(() => dividirTelefono(defaultValue));
  const [car, setCar] = useState(ini[0]), [num, setNum] = useState(ini[1]);
  const [tocado, setTocado] = useState(false);
  const solo = (v: string, max: number) => v.replace(/\D/g, "").slice(0, max);
  const local = tocado ? validarTelefono(car, num) : null;
  const mensaje = errors?.[name] ?? local;
  const cls = baseSinAncho + (mensaje ? ROJO : "");
  return (
    <div className={className}>
      <label htmlFor={`${name}_car`} className="mb-1 block text-xs text-ink-60">{label}</label>
      <input type="hidden" name={name} value={car || num ? `${car} ${num}`.trim() : ""} />
      <div className="flex items-center gap-2">
        <input id={`${name}_car`} aria-label="Característica" aria-invalid={!!mensaje} value={car} inputMode="numeric" autoComplete="off" placeholder="11" maxLength={4}
          onChange={(e) => setCar(solo(e.target.value, 4))} onBlur={() => setTocado(true)} className={cls + " w-20 shrink-0 text-center"} />
        <span className="text-ink-40" aria-hidden>–</span>
        <input id={`${name}_num`} aria-label="Número de teléfono" aria-invalid={!!mensaje} value={num} inputMode="numeric" autoComplete="off" placeholder="2345 6789" maxLength={8}
          onChange={(e) => setNum(solo(e.target.value, 8))} onBlur={() => setTocado(true)} className={cls + " min-w-0 flex-1"} />
      </div>
      {mensaje && <MensajeError>{mensaje}</MensajeError>}
    </div>
  );
}

const pesosDefecto = (v: string | number | null | undefined) => {
  if (v == null || v === "") return "";
  const n = Number(v);
  return Number.isFinite(n) ? "$" + n.toLocaleString("es-AR", { maximumFractionDigits: 2 }) : String(v);
};

function Selector({ name, label, opciones, defaultValue, errors, requerido }: { name: string; label: string; opciones: readonly (readonly [string, string])[]; defaultValue?: string | null; errors?: Record<string, string>; requerido?: boolean }) {
  const err = errors?.[name];
  return (
    <div>
      <label htmlFor={name} className="mb-1 block text-xs text-ink-60">{label}</label>
      <Select id={name} name={name} defaultValue={defaultValue ?? ""} required={requerido} aria-invalid={!!err} options={opciones} className={err ? ROJO : undefined} />
      {err && <MensajeError>{err}</MensajeError>}
    </div>
  );
}

export function ProveedorForm({ proveedor, campos, fijos, onDone, onCancel }: { proveedor: Fila | null; campos: CampoDef[]; fijos: FijoCfg[]; onDone: () => void; onCancel: () => void }) {
  const [state, action, pending] = useActionState(async (prev: FormState, fd: FormData) => {
    const r = await guardarProveedor(prev, fd);
    if (r.ok) onDone();
    return r;
  }, {});
  // Errores del cliente (previos al envío) + del servidor. Un error desaparece cuando se edita ese campo.
  const [cliente, setCliente] = useState<Record<string, string>>({});
  const [tocados, setTocados] = useState<Set<string>>(new Set());
  const [aviso, setAviso] = useState(false);
  const e = Object.fromEntries(Object.entries({ ...state.errors, ...cliente }).filter(([k]) => !tocados.has(k)));
  const p = proveedor;
  const cfg = new Map(fijos.map((f) => [f.clave, f]));
  const oculto = (k: string) => cfg.get(k)?.oculto === true;
  const L = (k: string) => cfg.get(k)?.etiqueta || FIJOS_PROVEEDOR.find((f) => f.clave === k)?.etiqueta || k;
  const val = (k: string) => (p as unknown as Record<string, string | number | null> | null)?.[k];

  // Cada campo del sistema, con su control. Los ocultos no se dibujan.
  const fijo = (k: string): React.ReactNode => {
    switch (k) {
      case "nombre": return <Campo key={k} name={k} label={L(k) + " *"} errors={e} defaultValue={p?.nombre} required autoFocus className="col-span-2" />;
      case "cuit": return <Campo key={k} name={k} label={L(k)} errors={e} defaultValue={p?.cuit} mascara="cuit" />;
      case "tipo": return <Selector key={k} name={k} label={L(k)} opciones={TIPOS} defaultValue={p?.tipo} />;
      case "condicion_iva": return <Selector key={k} name={k} label={L(k)} opciones={CONDICIONES_IVA} defaultValue={p?.condicion_iva} />;
      case "telefono": return <CampoTelefono key={k} name={k} label={L(k)} errors={e} defaultValue={p?.telefono} />;
      case "email": return <Campo key={k} name={k} label={L(k)} errors={e} defaultValue={p?.email} mascara="email" />;
      case "compra_minima": return <Campo key={k} name={k} label={L(k)} errors={e} defaultValue={pesosDefecto(p?.compra_minima)} mascara="pesos" />;
      case "plazo_entrega_dias": return <Campo key={k} name={k} label={L(k)} errors={e} defaultValue={p?.plazo_entrega_dias} mascara="entero" />;
      case "plazo_pago_dias": return <Campo key={k} name={k} label={L(k)} errors={e} defaultValue={p?.plazo_pago_dias} mascara="entero" />;
      case "codigo_postal": return <Campo key={k} name={k} label={L(k)} errors={e} defaultValue={p?.codigo_postal} mascara="cp" />;
      case "pagina_web": return <Campo key={k} name={k} label={L(k)} errors={e} defaultValue={p?.pagina_web} mascara="url" />;
      case "condicion_pago": return <Campo key={k} name={k} label={L(k)} errors={e} defaultValue={p?.condicion_pago} placeholder="Contado, 30 días…" />;
      case "observaciones": return (
        <div key={k} className="col-span-2">
          <label htmlFor={k} className="mb-1 block text-xs text-ink-60">{L(k)}</label>
          <textarea id={k} name={k} rows={3} defaultValue={p?.observaciones ?? ""} className={base + " h-auto py-2"} />
        </div>
      );
      default: return <Campo key={k} name={k} label={L(k)} errors={e} defaultValue={val(k)} />;
    }
  };

  // Campos propios: cada uno va a su sección (o a "Campos propios" si no eligieron ninguna).
  const propio = (c: CampoDef): React.ReactNode => {
    const actual = (p?.campos_extra as Record<string, unknown> | null)?.[c.clave];
    const name = `x_${c.clave}`;
    const etiqueta = c.etiqueta + (c.obligatorio ? " *" : "");
    if (c.tipo_dato === "booleano") return <Checkbox key={c.clave} className="items-center pt-6" name={name} defaultChecked={actual === true} label={c.etiqueta} />;
    if (c.tipo_dato === "lista") {
      const opciones = c.opciones.map((o) => [o, o] as const);
      // Si el valor guardado ya no está entre las opciones, se muestra igual para no perderlo en silencio.
      const huerfano = typeof actual === "string" && actual && !c.opciones.includes(actual) ? [[actual, `${actual} (ya no está en la lista)`] as const] : [];
      return <Selector key={c.clave} name={name} label={etiqueta} opciones={[...opciones, ...huerfano]} defaultValue={actual == null ? "" : String(actual)} errors={e} requerido={c.obligatorio} />;
    }
    return <Campo key={c.clave} name={name} label={etiqueta} errors={e} defaultValue={actual == null ? "" : String(actual)}
      type={c.tipo_dato === "fecha" ? "date" : "text"} mascara={c.tipo_dato === "entero" ? "entero" : c.tipo_dato === "decimal" ? "cantidad" : undefined} required={c.obligatorio} />;
  };

  const extras = [...new Set(campos.map((c) => seccionDeGrupo(c.grupo)))].filter((g) => !(SECCIONES_FIJAS as readonly string[]).includes(g));
  extras.sort((a, b) => (a === GRUPO_DEFECTO ? 1 : 0) - (b === GRUPO_DEFECTO ? 1 : 0));
  const secciones = [...SECCIONES_FIJAS, ...extras].map((titulo) => ({
    titulo,
    items: [
      ...FIJOS_PROVEEDOR.filter((f) => f.seccion === titulo && f.clave !== "observaciones" && !oculto(f.clave)).map((f) => fijo(f.clave)),
      ...campos.filter((c) => seccionDeGrupo(c.grupo) === titulo).map(propio),
      // Observaciones va siempre al final de su sección, después de los campos propios.
      ...(titulo === "Condiciones comerciales" && !oculto("observaciones") ? [fijo("observaciones")] : []),
    ],
  })).filter((s) => s.items.length > 0);

  return (
    <form
      noValidate
      onInput={(ev) => {
        const n = (ev.target as HTMLInputElement).name;
        const clave = n === "" ? (ev.target as HTMLElement).id.replace(/_(car|num)$/, "") : n;
        if (clave) setTocados((t) => new Set(t).add(clave));
      }}
      onSubmit={(ev) => {
        // Sin action={}: React 19 vaciaría el formulario tras un envío con errores.
        ev.preventDefault();
        const form = ev.currentTarget;
        // noValidate: los obligatorios los validamos acá para mostrarlos con el mismo estilo.
        const fd = new FormData(form);
        const errs = validarFormulario(fd);
        for (const el of form.querySelectorAll<HTMLInputElement>("input[required]")) {
          if (!el.value.trim() && el.name && !errs[el.name]) errs[el.name] = "Este campo es obligatorio.";
        }
        setTocados(new Set());
        if (Object.keys(errs).length) {
          setCliente(errs); setAviso(true);
          const primero = Object.keys(errs)[0];
          const el = document.getElementById(primero) ?? document.getElementById(`${primero}_car`);
          el?.scrollIntoView({ block: "center", behavior: "smooth" }); el?.focus({ preventScroll: true });
          return;
        }
        setCliente({}); setAviso(false);
        startTransition(() => action(fd));
      }}
      onKeyDown={(ev) => {
        // Enter salta a la siguiente celda en vez de guardar (en los campos de texto; los botones y listas siguen igual).
        if (ev.key !== "Enter" || ev.nativeEvent.isComposing) return;
        const t = ev.target as HTMLElement;
        if (t.tagName !== "INPUT" || (t as HTMLInputElement).type === "checkbox") return;
        ev.preventDefault();
        const lista = [...ev.currentTarget.querySelectorAll<HTMLElement>("input:not([type=hidden]):not([disabled]), textarea:not([disabled]), button[role=combobox]:not([disabled])")];
        lista[lista.indexOf(t) + 1]?.focus();
      }}
      className="flex min-h-0 flex-1 flex-col"
    >
      {p && <input type="hidden" name="id" value={p.id} />}
      <div className="flex-1 space-y-6 overflow-auto px-6 pb-6">
        {secciones.map((s) => (
          <section key={s.titulo} className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-40">{s.titulo}</h3>
            <div className="grid grid-cols-2 gap-3">{s.items}</div>
          </section>
        ))}
      </div>
      <div className="flex items-center gap-3 border-t border-line px-6 py-4">
        {(aviso || state.message) && (
          <p role="alert" className="mr-auto flex items-center gap-1.5 rounded-md bg-[#c0392b]/10 px-3 py-2 text-xs font-medium text-[#c0392b]"><TriangleAlert className="size-4 flex-none" /> {aviso ? MSG_ERROR : state.message}</p>
        )}
        <button type="button" onClick={onCancel} className="ml-auto h-10 rounded-lg px-4 text-ink-60 transition-colors hover:bg-wash">Cancelar</button>
        <button type="submit" disabled={pending} className="h-10 rounded-lg bg-ink px-5 font-medium text-white disabled:opacity-60">
          {pending ? "Guardando…" : p ? "Guardar cambios" : "Crear proveedor"}
        </button>
      </div>
    </form>
  );
}
