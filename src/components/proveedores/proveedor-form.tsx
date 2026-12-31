"use client";
import { TriangleAlert } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Checkbox } from "@/components/ui/checkbox";
import { InputMask } from "@/components/ui/input-mask";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { MASCARAS, type Mascara } from "@/lib/mascaras";
import { guardarProveedor, type FormState } from "@/app/(app)/proveedores/actions";
import { AJUSTES_POR_CONDICION, BLOQUEADOS_SIN_FACTURA, FIJOS_PROVEEDOR, GRUPO_DEFECTO, SECCIONES_FIJAS, seccionDeGrupo, type CampoDef, type FijoCfg } from "@/lib/campos";
import { EMITE, sinFacturaLegal } from "@/lib/facturas";
import { CONDICIONES_IVA, TIPOS } from "@/lib/proveedor-schema";
import type { Fila } from "./proveedores-view";
import { PestanaDocumentos, type DocumentosPendientes } from "./pestana-documentos";
import { PestanaPrecios, type FilaNueva, type PreciosPendientes } from "./pestana-precios";
import { guardarDescuentos, guardarPrecios } from "@/app/(app)/proveedores/archivos-actions";
import { reglaIva } from "@/lib/iva";
import { datosDeFactura, type Invalido } from "@/lib/alta-desde-factura";
import type { ComprobanteLeido } from "@/lib/comprobantes";
import { buscarCruces } from "@/app/(app)/proveedores/cruces-actions";
import { avisar, confirmar } from "@/lib/confirmar";
import { DesdeFactura } from "./desde-factura";
import { Bloque, type TemaBloque } from "./bloque";
import { CondicionesPago } from "./condiciones-pago";
import { CLAVE_VENCIMIENTOS, errorVencimientos, leerVencimientos } from "@/lib/vencimientos";
import { SelectField } from "@/components/ui/fields";
import { reglaDolar, TIPOS_DOLAR } from "@/lib/regla-dolar";

const ROJO = " border-[#c0392b] bg-[#c0392b]/[.04] ring-2 ring-[#c0392b]/25";
const baseSinAncho = "h-10 rounded-lg border border-line bg-white px-3 outline-none transition-shadow placeholder:text-ink-40 focus:ring-2 focus:ring-ink/20";

export type Pestana = "datos" | "comercial" | "seguimiento" | "precios" | "documentos";
const PESTANAS: { id: Pestana; titulo: string }[] = [{ id: "datos", titulo: "Datos generales" }, { id: "comercial", titulo: "Datos comerciales" }, { id: "seguimiento", titulo: "Seguimiento y desempeño" }, { id: "precios", titulo: "Lista de precios" }, { id: "documentos", titulo: "Documentos" }];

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
  if (fd.get("vencimientos")) {
    const msg = errorVencimientos(leerVencimientos(fd.get("vencimientos")));
    if (msg) errs.vencimientos = msg;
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

const SIN_DEFINIR = [["", "Sin definir"]] as const;

function Selector({ name, label, opciones, defaultValue, errors, requerido, onChange, valorFijo, nota }: { name: string; label: string; opciones: readonly (readonly [string, string])[]; defaultValue?: string | null; errors?: Record<string, string>; requerido?: boolean; onChange?: (v: string) => void; /** Si se pasa, el campo queda bloqueado con ese valor. */ valorFijo?: string; nota?: string }) {
  const err = errors?.[name];
  return (
    <div>
      <label htmlFor={name} className="mb-1 block text-xs text-ink-60">{label}</label>
      {valorFijo !== undefined ? (
        <>
          <input type="hidden" name={name} value={valorFijo} />
          <Select id={name} value={valorFijo} disabled options={opciones} placeholder={null} className="cursor-not-allowed bg-wash" />
        </>
      ) : (
        <Select id={name} name={name} defaultValue={defaultValue ?? ""} onChange={onChange} required={requerido} aria-invalid={!!err} options={opciones} className={err ? ROJO : undefined} />
      )}
      {nota && <p className="mt-1 text-xs text-ink-40">{nota}</p>}
      {err && <MensajeError>{err}</MensajeError>}
    </div>
  );
}

/** Qué dólar se usa con este proveedor; con «valor acordado» se carga el número. */
function DolarDelProveedor({ tipo, acordado, errors }: { tipo?: string | null; acordado?: number | null; errors?: Record<string, string> }) {
  const [elegido, setElegido] = useState<string>(reglaDolar({ dolar_tipo: tipo }).tipo);
  return (
    <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="grid grid-cols-2 gap-3 rounded-xl bg-white p-3">
      <SelectField name="dolar_tipo" label="Qué dólar usa" options={TIPOS_DOLAR} placeholder={null} value={elegido} onChange={setElegido} className={elegido === "acordado" ? undefined : "col-span-2"} />
      {elegido === "acordado" && <Campo name="dolar_acordado" label="Valor del dólar acordado *" errors={errors} defaultValue={pesosDefecto(acordado)} mascara="pesos" />}
    </motion.div>
  );
}

export function ProveedorForm({ proveedor, campos, fijos, onDone, onCancel, onAbrir, seguimiento, inicial = "datos" }: { /** Solo en la página del proveedor: en el alta no hay historial. */ seguimiento?: React.ReactNode; inicial?: Pestana; onAbrir?: (id: string) => void; proveedor: Fila | null; campos: CampoDef[]; fijos: FijoCfg[]; onDone: () => void; onCancel: () => void }) {
  // Errores del cliente (previos al envío) + del servidor. Un error desaparece cuando se edita ese campo.
  const [cliente, setCliente] = useState<Record<string, string>>({});
  const [tocados, setTocados] = useState<Set<string>>(new Set());
  const [condIva, setCondIva] = useState(proveedor?.condicion_iva ?? "");
  const [pestana, setPestana] = useState<Pestana>(inicial);
  const [emite, setEmite] = useState(proveedor?.emite ?? "");
  // Para un proveedor nuevo, la lista se revisa con lo que se va eligiendo en el formulario.
  const [elegidos, setElegidos] = useState<Record<string, string>>({});
  const [usd, setUsd] = useState(proveedor?.cotiza_usd ?? false);
  const precios = useRef<PreciosPendientes>(null);
  const filasNuevas = useRef<FilaNueva[]>([]);
  const descuentosNuevos = useRef<string | null>(null);
  const documentos = useRef<DocumentosPendientes>(null);
  // La factura que emite completa la condición frente al IVA; se puede corregir a mano.
  const elegirEmite = (v: string) => {
    setEmite(v);
    if (v === "factura_a") setCondIva("responsable_inscripto");
    if (v === "factura_c" && condIva !== "exento") setCondIva("monotributo");
    if (sinFacturaLegal(v)) setCondIva("");
  };
  const [motivos, setMotivos] = useState<{ campo?: string; texto: string }[] | null>(null);
  const p = proveedor;
  // Alta desde una factura: lo leído pasa a ser el valor inicial de los campos, que se vuelven a dibujar.
  const [relleno, setRelleno] = useState<{ version: number; d: Record<string, unknown> | null }>({ version: 0, d: null });
  const d = (p ?? relleno.d) as Fila | null;
  const [lectura, setLectura] = useState<{ faltan: string[]; invalidos: Invalido[] } | null>(null);
  const formulario = useRef<HTMLFormElement>(null);
  // Cruces que ya se le mostraron y decidió seguir: no se vuelven a preguntar.
  const vistos = useRef(new Set<string>());
  const cfg = new Map(fijos.map((f) => [f.clave, f]));
  const oculto = (k: string) => cfg.get(k)?.oculto === true;
  const L = (k: string) => cfg.get(k)?.etiqueta || FIJOS_PROVEEDOR.find((f) => f.clave === k)?.etiqueta || k;
  const etiquetaDe = (name: string) => name === "vencimientos" ? "Vencimientos" : name.startsWith("x_") ? campos.find((c) => c.clave === name.slice(2))?.etiqueta ?? name : L(name).replace(/ \*$/, "");
  function avisarErrores(errs?: Record<string, string>, mensaje?: string) {
    const lista = Object.entries(errs ?? {}).map(([campo, texto]) => ({ campo, texto: `${etiquetaDe(campo)}: ${texto}` }));
    setMotivos(lista.length ? lista : [{ texto: mensaje ?? "No pudimos guardar el proveedor. Probá de nuevo." }]);
  }
  const cerrarAviso = () => {
    const campo = motivos?.find((m) => m.campo)?.campo;
    setMotivos(null);
    if (campo) irAlCampo(campo);
  };
  const irAlCampo = (campo: string) => {
    setTimeout(() => { const el = document.getElementById(campo) ?? document.getElementById(`${campo}_car`); const solapa = el?.closest("[role=tabpanel]")?.id.replace("panel-", ""); if (solapa) setPestana(solapa as Pestana); requestAnimationFrame(() => { el?.scrollIntoView({ block: "center", behavior: "smooth" }); el?.focus({ preventScroll: true }); }); }, 200);
  };
  /** Muestra los datos que ya figuran en otro proveedor. Devuelve true si se puede seguir. */
  async function revisarCruces(valores: Record<string, string>, confirmarTexto: string) {
    const lista = (await buscarCruces(valores).catch(() => [])).filter((c) => !vistos.current.has(`${c.campo}|${c.proveedorId}|${c.valor}`));
    if (!lista.length) return true;
    const nombres = [...new Set(lista.map((c) => c.proveedor))];
    const abrir = await confirmar({
      titulo: nombres.length === 1 ? `Puede que ya esté cargado: ${nombres[0]}` : "Hay datos que ya figuran en otros proveedores",
      mensaje: lista.map((c) => `${etiquetaDe(c.campo)} «${c.valor}» ya está en ${c.proveedor}.`).join("\n"),
      confirmar: onAbrir && nombres.length === 1 ? "Abrir el que ya existe" : "Revisar",
      cancelar: confirmarTexto, bloqueante: true,
    });
    if (abrir) { if (onAbrir && nombres.length === 1) onAbrir(lista[0].proveedorId); return false; }
    for (const c of lista) vistos.current.add(`${c.campo}|${c.proveedorId}|${c.valor}`);
    return true;
  }

  function completar(leido: ComprobanteLeido, archivo: File) {
    const { valores, invalidos } = datosDeFactura(leido);
    const fd = new FormData(formulario.current!);
    // Lo que ya escribiste a mano gana sobre lo que dice la factura.
    const tipeado = Object.fromEntries([...fd.entries()].filter((x): x is [string, string] => typeof x[1] === "string" && x[1].trim() !== ""));
    const v: Record<string, string> = { ...valores, ...tipeado };
    const numero = (t?: string) => (t ? Number(t.replace(/[$\s.]/g, "").replace(",", ".")) : null);
    setRelleno((r) => ({ version: r.version + 1, d: {
      ...v, compra_minima: numero(v.compra_minima), dolar_acordado: numero(v.dolar_acordado), cotiza_usd: v.cotiza_usd === "on",
      campos_extra: Object.fromEntries(campos.map((c) => [c.clave, c.tipo_dato === "booleano" ? v[`x_${c.clave}`] === "on" : v[`x_${c.clave}`] ?? null])),
    } }));
    setEmite(v.emite ?? "");
    setCondIva(v.condicion_iva ?? "");
    setCliente({});
    setLectura({ faltan: [], invalidos });
    documentos.current?.agregar(archivo, "factura");
    void revisarCruces(v, "Seguir cargando");
  }

  // Después de redibujar con lo leído: qué quedó sin completar, marcado en el formulario.
  useEffect(() => {
    const form = formulario.current;
    if (!relleno.version || !form) return;
    const t = setTimeout(() => {
      const fd = new FormData(form);
      const nombres = [...FIJOS_PROVEEDOR.filter((f) => !oculto(f.clave) && f.clave !== "observaciones").map((f) => f.clave), ...campos.filter((c) => c.tipo_dato !== "booleano").map((c) => `x_${c.clave}`)];
      const faltan = nombres.filter((n) => fd.has(n) && !String(fd.get(n)).trim());
      for (const n of faltan) (document.getElementById(n) ?? document.getElementById(`${n}_car`))?.setAttribute("data-falta", "");
      setLectura((l) => l && { ...l, faltan });
    }, 50);
    return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al redibujar
  }, [relleno.version]);

  useEffect(() => {
    if (!motivos) return;
    const tecla = (ev: KeyboardEvent) => { if (ev.key === "Escape" || ev.key === "Enter") { ev.stopPropagation(); ev.preventDefault(); cerrarAviso(); } };
    window.addEventListener("keydown", tecla, true);
    return () => window.removeEventListener("keydown", tecla, true);
  });
  const [state, action, pending] = useActionState(async (prev: FormState, fd: FormData) => {
    const r = await guardarProveedor(prev, fd);
    if (r.ok && r.id && filasNuevas.current.length) {
      const lista = await guardarPrecios(r.id, filasNuevas.current).catch(() => ({ ok: false }));
      if (!lista.ok) void avisar("El proveedor se creó, pero la lista no se guardó", "Entrá al proveedor y volvé a subirla en «Lista de precios».");
    }
    if (r.ok && r.id && !p && descuentosNuevos.current) {
      const d = await guardarDescuentos(r.id, descuentosNuevos.current, true).catch(() => ({ ok: false }));
      if (!d.ok) void avisar("El proveedor se creó, pero no se guardaron los descuentos", "Anotalos a mano en «Lista de precios».");
    }
    if (r.ok && r.id && !p && documentos.current) {
      const fallidos = await documentos.current.subirA(r.id);
      if (fallidos.length) void avisar("El proveedor se creó, pero faltó subir archivos", `Volvé a subirlos en «Documentos»: ${fallidos.join(", ")}.`);
    }
    if (r.ok) onDone();
    else avisarErrores(r.errors, r.message);
    return r;
  }, {});
  const e = Object.fromEntries(Object.entries({ ...state.errors, ...cliente }).filter(([k]) => !tocados.has(k)));
  const val = (k: string) => (d as unknown as Record<string, string | number | null> | null)?.[k];

  // Cada campo del sistema, con su control. Los ocultos no se dibujan.
  const fijo = (k: string): React.ReactNode => {
    switch (k) {
      case "nombre": return <Campo key={k} name={k} label={L(k) + " *"} errors={e} defaultValue={d?.nombre} required autoFocus className="sm:col-span-2" />;
      case "cuit": return <Campo key={k} name={k} label={L(k)} errors={e} defaultValue={d?.cuit} mascara="cuit" />;
      case "tipo": return <Selector key={k} name={k} label={L(k)} opciones={TIPOS} defaultValue={d?.tipo} />;
      case "emite": return <Selector key={k} name={k} label={L(k)} opciones={EMITE} defaultValue={d?.emite} onChange={elegirEmite}
        nota={sinFacturaLegal(emite) ? "Sus compras van a figurar en Facturas pendientes hasta que mande una factura válida." : undefined} />;
      // La clave cambia cuando el preset completa la condición, para que la lista muestre el valor nuevo.
      case "condicion_iva": if (sinFacturaLegal(emite)) return <Selector key={`${k}-bloqueado`} name={k} label={L(k)} opciones={SIN_DEFINIR} valorFijo="" />;
        return <Selector key={`${k}-${condIva}`} name={k} label={L(k)} opciones={CONDICIONES_IVA} defaultValue={condIva} onChange={setCondIva} />;
      case "telefono": return <CampoTelefono key={k} name={k} label={L(k)} errors={e} defaultValue={d?.telefono} />;
      case "email": return <Campo key={k} name={k} label={L(k)} errors={e} defaultValue={d?.email} mascara="email" />;
      case "compra_minima": return <Campo key={k} name={k} label={L(k)} errors={e} defaultValue={pesosDefecto(d?.compra_minima)} mascara="pesos" />;
      case "plazo_entrega_dias": return <Campo key={k} name={k} label={L(k)} errors={e} defaultValue={d?.plazo_entrega_dias} mascara="entero" />;
      case "plazo_pago_dias": return <Campo key={k} name={k} label={L(k)} errors={e} defaultValue={d?.plazo_pago_dias} mascara="entero" />;
      case "codigo_postal": return <Campo key={k} name={k} label={L(k)} errors={e} defaultValue={d?.codigo_postal} mascara="cp" />;
      case "pagina_web": return <Campo key={k} name={k} label={L(k)} errors={e} defaultValue={d?.pagina_web} mascara="url" />;
      case "condicion_pago": return <Campo key={k} name={k} label={L(k)} errors={e} defaultValue={d?.condicion_pago} placeholder="Contado, 30 días…" />;
      case "observaciones": return (
        <div key={k} className="col-span-2">
          <label htmlFor={k} className="mb-1 block text-xs text-ink-60">{L(k)}</label>
          <textarea id={k} name={k} rows={3} defaultValue={d?.observaciones ?? ""} className={base + " h-auto py-2"} />
        </div>
      );
      default: return <Campo key={k} name={k} label={L(k)} errors={e} defaultValue={val(k)} />;
    }
  };

  // Campos propios: cada uno va a su sección (o a "Campos propios" si no eligieron ninguna).
  const propio = (c: CampoDef): React.ReactNode => {
    const actual = (d?.campos_extra as Record<string, unknown> | null)?.[c.clave];
    const name = `x_${c.clave}`;
    if (sinFacturaLegal(emite) && BLOQUEADOS_SIN_FACTURA.includes(c.clave))
      return <Selector key={`${c.clave}-bloqueado`} name={name} label={c.etiqueta} opciones={SIN_DEFINIR} valorFijo="" nota="Fijo: sin factura válida no hay IVA que discriminar." />;
    const etiqueta = c.etiqueta + (c.obligatorio ? " *" : "");
    if (c.tipo_dato === "booleano") return <Checkbox key={c.clave} className="items-center pt-6" name={name} defaultChecked={actual === true} label={c.etiqueta} />;
    if (c.tipo_dato === "lista") {
      const opciones = c.opciones.map((o) => [o, o] as const);
      // Si el valor guardado ya no está entre las opciones, se muestra igual para no perderlo en silencio.
      // Según la condición fiscal, algunos ajustes vienen fijos: Responsable inscripto discrimina IVA (Sí); monotributo, exento y consumidor final no (No, precios con IVA incluido).
      const fijo = AJUSTES_POR_CONDICION[condIva]?.[c.clave];
      if (fijo && c.opciones.includes(fijo.valor))
        return <Selector key={c.clave} name={name} label={etiqueta} opciones={opciones} valorFijo={fijo.valor} nota={fijo.nota} />;
      const huerfano = typeof actual === "string" && actual && !c.opciones.includes(actual) ? [[actual, `${actual} (ya no está en la lista)`] as const] : [];
      return <Selector key={c.clave} name={name} label={etiqueta} opciones={[...opciones, ...huerfano]} onChange={(v) => setElegidos((x) => ({ ...x, [c.clave]: v }))} defaultValue={actual == null ? "" : String(actual)} errors={e} requerido={c.obligatorio} />;
    }
    return <Campo key={c.clave} name={name} label={etiqueta} errors={e} defaultValue={actual == null ? "" : String(actual)}
      type={c.tipo_dato === "fecha" ? "date" : "text"} mascara={c.tipo_dato === "entero" ? "entero" : c.tipo_dato === "decimal" ? "cantidad" : undefined} required={c.obligatorio} />;
  };

  // La ficha se dibuja en bloques temáticos. Lo que no está asignado a ninguno cae en «Otros datos».
  const nodos = new Map<string, React.ReactNode>();
  for (const f of FIJOS_PROVEEDOR) if (!oculto(f.clave)) nodos.set(f.clave, fijo(f.clave));
  for (const c of campos) if (seccionDeGrupo(c.grupo) === "Condiciones comerciales" || seccionDeGrupo(c.grupo) === "Datos generales") nodos.set(c.clave, propio(c));
  const tomar = (...claves: string[]) => claves.flatMap((k) => { const n = nodos.get(k); nodos.delete(k); return n ? [n] : []; });
  const observaciones = tomar("observaciones");

  type Grupo = { tema: TemaBloque; titulo: string; items: React.ReactNode[]; ancho?: boolean; unaColumna?: boolean };
  const identidad: Grupo = { tema: "identidad", titulo: "Identificación", items: tomar("nombre", "cuit", "tipo", "rubro", "nombre_contacto"), ancho: true };
  const contacto: Grupo = { tema: "contacto", titulo: "Contacto", items: tomar("telefono", "email", "pagina_web") };
  const ubicacion: Grupo = { tema: "ubicacion", titulo: "Ubicación", items: tomar("direccion", "ciudad", "provincia", "codigo_postal") };
  const facturacion: Grupo = { tema: "facturacion", titulo: "Facturación e impuestos", items: tomar("emite", "condicion_iva", "discrimina_iva", "alicuota_habitual_de_iva") };
  const pago: Grupo = { tema: "pago", titulo: "Condiciones de pago", items: (tomar("condicion_pago", "plazo_pago_dias", "medio_pago"), oculto("condicion_pago") && oculto("medio_pago") ? [] : [
    <CondicionesPago key="pago" condicion={d?.condicion_pago} plazo={d?.plazo_pago_dias} medio={d?.medio_pago} guardados={(d?.campos_extra as Record<string, unknown> | null)?.[CLAVE_VENCIMIENTOS]}
      etiquetaCondicion={L("condicion_pago")} etiquetaMedio={L("medio_pago")} error={e.vencimientos} conCondicion={!oculto("condicion_pago")} conMedio={!oculto("medio_pago")} />,
  ]) };
  const precio: Grupo = { tema: "precios", titulo: "Precios y moneda", unaColumna: true, items: [
    ...tomar("entrega_lista_de_precios", "modalidad_habitual_de_precios"),
    <label key="cotiza_usd" className="flex items-start gap-2 rounded-xl bg-white p-3 text-sm">
      <input type="checkbox" name="cotiza_usd" defaultChecked={d?.cotiza_usd} onChange={(ev) => setUsd(ev.target.checked)} className="mt-0.5 size-4 accent-ink" />
      <span>Cotiza en dólares<span className="block text-xs text-ink-40">Su lista de precios está en US$. Se le paga en pesos, al dólar que elijas, el día de cada pago.</span></span>
    </label>,
    ...(usd ? [<DolarDelProveedor key="dolar" tipo={d?.dolar_tipo} acordado={d?.dolar_acordado} errors={e} />] : []),
  ] };
  const minimos: Grupo = { tema: "minimos", titulo: "Mínimos de compra", items: tomar("compra_minima") };
  const envio: Grupo = { tema: "envio", titulo: "Entrega y envío", items: tomar("plazo_entrega_dias", "condiciones_envio") };
  // Lo que queda son campos propios de la empresa (de las dos secciones fijas) y las secciones que haya creado.
  const otrosGenerales = tomar(...campos.filter((c) => seccionDeGrupo(c.grupo) === "Datos generales").map((c) => c.clave));
  const otrosComerciales = tomar(...campos.filter((c) => seccionDeGrupo(c.grupo) === "Condiciones comerciales").map((c) => c.clave));
  const extras = [...new Set(campos.map((c) => seccionDeGrupo(c.grupo)))].filter((g) => !(SECCIONES_FIJAS as readonly string[]).includes(g));
  extras.sort((a, b) => (a === GRUPO_DEFECTO ? 1 : 0) - (b === GRUPO_DEFECTO ? 1 : 0));
  const columnas: Record<"datos" | "comercial", Grupo[][]> = {
    datos: [[identidad], [contacto], [ubicacion], [{ tema: "otros", titulo: "Otros datos", items: otrosGenerales, ancho: true }]],
    comercial: [
      [facturacion, pago, precio],
      [minimos, envio, { tema: "otros", titulo: "Otros datos comerciales", items: otrosComerciales },
        ...extras.map((titulo): Grupo => ({ tema: "otros", titulo, items: campos.filter((c) => seccionDeGrupo(c.grupo) === titulo).map(propio) }))],
    ],
  };
  const bloque = (g: Grupo) => g.items.length > 0 && (
    <Bloque key={g.titulo} tema={g.tema} titulo={g.titulo} className={cn(g.ancho && "lg:col-span-2", g.unaColumna && "[&>div]:sm:grid-cols-1")}>{g.items}</Bloque>
  );

  return (
    <form
      ref={formulario}
      noValidate
      onInput={(ev) => {
        (ev.target as HTMLElement).removeAttribute("data-falta");
        const n = (ev.target as HTMLInputElement).name;
        const clave = n === "" ? (ev.target as HTMLElement).id.replace(/_(car|num)$/, "") : n;
        if (clave) setTocados((t) => new Set(t).add(clave));
        if ((ev.target as HTMLElement).closest("#vencimientos")) setTocados((t) => new Set(t).add("vencimientos"));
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
          setCliente(errs); avisarErrores(errs);
          return;
        }
        setCliente({}); setMotivos(null);
        if (p) { startTransition(() => action(fd)); return; }
        void (async () => {
          const escrito = Object.fromEntries([...fd.entries()].filter((x): x is [string, string] => typeof x[1] === "string"));
          if (!(await revisarCruces(escrito, "Crear igual"))) return;
          const lista = precios.current ? await precios.current.preparar() : { filas: [], descuentos: null };
          if (!lista) { setPestana("precios"); return; }
          filasNuevas.current = lista.filas; descuentosNuevos.current = lista.descuentos;
          startTransition(() => action(fd));
        })();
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
      <div role="tablist" aria-label="Secciones del proveedor" className="flex gap-1 border-b border-line px-6">
        {PESTANAS.filter((t) => t.id !== "seguimiento" || seguimiento).map((t) => {
          return (
            <button key={t.id} type="button" role="tab" id={`tab-${t.id}`} aria-selected={pestana === t.id} aria-controls={`panel-${t.id}`}
              onClick={() => setPestana(t.id)}
              className={cn("relative h-10 px-3 text-sm outline-none transition-colors focus-visible:text-ink ", pestana === t.id ? "font-medium text-ink" : "text-ink-60 hover:text-ink")}>
              {t.titulo}
              {pestana === t.id && <motion.span layoutId="tab-prov" className="absolute inset-x-1 -bottom-px h-0.5 rounded-full bg-ink" />}
            </button>
          );
        })}
      </div>
      {seguimiento && (
        <div role="tabpanel" id="panel-seguimiento" aria-labelledby="tab-seguimiento" hidden={pestana !== "seguimiento"} className="min-h-0 flex-1 overflow-auto px-6 py-5">
          {pestana === "seguimiento" && seguimiento}
        </div>
      )}
      <div role="tabpanel" id="panel-precios" aria-labelledby="tab-precios" hidden={pestana !== "precios"} className="flex-1 overflow-auto px-6 py-6">
        {p ? <PestanaPrecios proveedorId={p.id} puedeEscribir usd={p.cotiza_usd} />
          : <PestanaPrecios ref={precios} puedeEscribir usd={usd} reglaNueva={reglaIva({ condicion_iva: condIva || null, emite: emite || null, campos_extra: elegidos })} />}
      </div>
      <div role="tabpanel" id="panel-documentos" aria-labelledby="tab-documentos" hidden={pestana !== "documentos"} className="flex-1 overflow-auto px-6 py-6">
        {p ? <PestanaDocumentos proveedorId={p.id} puedeEscribir activa={pestana === "documentos"} />
          : <PestanaDocumentos ref={documentos} puedeEscribir activa={false} />}
      </div>
      {(["datos", "comercial"] as const).map((id) => (
        <div key={id} role="tabpanel" id={`panel-${id}`} aria-labelledby={`tab-${id}`} hidden={pestana !== id} className={cn("flex-1 space-y-6 overflow-auto px-6 pb-6 pt-5", pestana !== id && "hidden")}>
          {!p && id === "datos" && <DesdeFactura onLeido={completar} />}
          {!p && id === "datos" && lectura && (
            <motion.div key={`lectura-${relleno.version}`} role="alert" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="space-y-2 rounded-2xl border border-[#d97706] bg-[#fef3c7] p-3 text-sm text-[#92400e]">
              {lectura.invalidos.map((i) => <p key={i.campo}><b className="font-semibold">{etiquetaDe(i.campo)}:</b> se leyó «{i.valor}», pero no es válido. Cargalo a mano.</p>)}
              {lectura.faltan.length > 0 ? <>
                <p className="flex gap-2 font-semibold"><TriangleAlert className="mt-0.5 size-4 flex-none" /> No se reconocieron {lectura.faltan.length} datos. Tocá uno para completarlo.</p>
                <div className="flex flex-wrap gap-1.5">{lectura.faltan.map((n) => <button key={n} type="button" onClick={() => irAlCampo(n)} className="rounded-full border border-[#d97706]/50 bg-white px-2.5 py-1 text-xs font-medium hover:bg-[#fde68a]">{etiquetaDe(n)}</button>)}</div>
              </> : <p>Se completaron todos los datos. Revisalos antes de crear.</p>}
            </motion.div>
          )}
          <div key={relleno.version} className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
            {id === "datos" ? columnas.datos.flat().map(bloque) : (
              <>
                {columnas.comercial.map((col, i) => <div key={i} className="min-w-0 space-y-4">{col.map(bloque)}</div>)}
                {observaciones.length > 0 && <div className="grid grid-cols-2 lg:col-span-2">{observaciones}</div>}
              </>
            )}
          </div>
        </div>
      ))}
      <div className={cn("flex items-center gap-3 border-t border-line px-6 py-4", pestana !== "datos" && pestana !== "comercial" && !!p && "hidden")}>
        <button type="button" onClick={onCancel} className="ml-auto h-10 rounded-lg px-4 text-ink-60 transition-colors hover:bg-wash">Cancelar</button>
        <button type="submit" disabled={pending} className="h-10 rounded-lg bg-ink px-5 font-medium text-white disabled:opacity-60">
          {pending ? "Guardando…" : p ? "Guardar cambios" : "Crear proveedor"}
        </button>
      </div>
      {typeof document !== "undefined" && createPortal(
        <AnimatePresence>
          {motivos && (
            <div key="aviso" className="fixed inset-0 z-[270] grid place-items-center p-4">
              <motion.div aria-hidden initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={cerrarAviso} className="absolute inset-0 bg-ink/40 backdrop-blur-[6px]" />
              <motion.div role="alertdialog" aria-modal="true" aria-labelledby="aviso-t"
                initial={{ opacity: 0, y: -80, scale: 0.92 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -40, scale: 0.96, transition: { duration: 0.16 } }}
                transition={{ type: "spring", stiffness: 380, damping: 26 }}
                className="relative w-full max-w-[460px] overflow-hidden rounded-3xl border-2 border-[#c0392b] bg-white p-6 shadow-[0_32px_96px_rgba(192,57,43,.35)]">
                {/* Parpadeo: el borde y el halo pulsan hasta que se cierra. */}
                <motion.span aria-hidden className="pointer-events-none absolute inset-0 rounded-3xl"
                  animate={{ boxShadow: ["inset 0 0 0 0 rgba(192,57,43,0)", "inset 0 0 0 6px rgba(192,57,43,.35)", "inset 0 0 0 0 rgba(192,57,43,0)"] }}
                  transition={{ duration: 1.1, repeat: Infinity, ease: "easeInOut" }} />
                <motion.div animate={{ scale: [1, 1.15, 1], opacity: [1, 0.55, 1] }} transition={{ duration: 1.1, repeat: Infinity, ease: "easeInOut" }}
                  className="mb-4 grid size-14 place-items-center rounded-2xl bg-[#c0392b]/10 text-[#c0392b]"><TriangleAlert className="size-8" strokeWidth={2} /></motion.div>
                <h2 id="aviso-t" className="text-lg font-semibold leading-6">No se pudo guardar el proveedor</h2>
                <p className="mt-1 text-ink-60">Revisá la información que está mal:</p>
                <ul className="mt-3 max-h-[40vh] space-y-1.5 overflow-auto">
                  {motivos.map((m, i) => (
                    <li key={i} className="flex items-start gap-2 rounded-lg bg-[#c0392b]/[.07] px-3 py-2 text-sm text-[#a93226]"><span className="mt-1.5 size-1.5 flex-none rounded-full bg-[#c0392b]" />{m.texto}</li>
                  ))}
                </ul>
                <div className="mt-6 flex justify-end">
                  <button type="button" autoFocus onClick={cerrarAviso} className="h-10 rounded-lg bg-[#c0392b] px-5 font-medium text-white outline-none transition-transform hover:-translate-y-px focus-visible:ring-2 focus-visible:ring-[#c0392b]/50 focus-visible:ring-offset-2 active:scale-[.97]">Entendido</button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>, document.body)}
    </form>
  );
}
