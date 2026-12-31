"use client";
import { Pencil } from "lucide-react";
import { formatPesos } from "@/lib/pesos";
import { nombreDolar, reglaDolar } from "@/lib/regla-dolar";
import { CLAVE_VENCIMIENTOS, leerVencimientos, resumenVencimientos } from "@/lib/vencimientos";
import { FIJOS_PROVEEDOR, GRUPO_DEFECTO, SECCIONES_FIJAS, seccionDeGrupo, type CampoDef, type FijoCfg } from "@/lib/campos";
import { EMITE } from "@/lib/facturas";
import { formatARS, fechaCorta } from "@/lib/format";
import { CONDICIONES_IVA, TIPOS } from "@/lib/proveedor-schema";
import { cn } from "@/lib/utils";
import type { Fila } from "./proveedores-view";

const etiquetaDe = (lista: readonly (readonly [string, string])[], v: string) => lista.find(([k]) => k === v)?.[1] ?? v;
const dias = (n: number) => `${n} ${n === 1 ? "día" : "días"}`;

function valorFijo(k: string, p: Fila): React.ReactNode {
  const v = (p as unknown as Record<string, string | number | null>)[k];
  if (v == null || v === "") return null;
  switch (k) {
    case "emite": return etiquetaDe(EMITE, String(v));
    case "tipo": return etiquetaDe(TIPOS, String(v));
    case "condicion_iva": return etiquetaDe(CONDICIONES_IVA, String(v));
    case "compra_minima": return formatARS(Number(v));
    case "plazo_entrega_dias": case "plazo_pago_dias": return dias(Number(v));
    case "email": return <a href={`mailto:${v}`} className="underline-offset-2 hover:underline">{v}</a>;
    case "telefono": return <a href={`tel:${String(v).replace(/[^\d+]/g, "")}`} className="underline-offset-2 hover:underline">{v}</a>;
    case "pagina_web": return <a href={/^https?:\/\//i.test(String(v)) ? String(v) : `https://${v}`} target="_blank" rel="noreferrer" className="underline-offset-2 hover:underline">{v}</a>;
    default: return String(v);
  }
}

function valorPropio(c: CampoDef, p: Fila): React.ReactNode {
  const v = (p.campos_extra as Record<string, unknown> | null)?.[c.clave];
  if (c.tipo_dato === "booleano") return v === true ? "Sí" : "No";
  if (v == null || v === "") return null;
  if (c.tipo_dato === "fecha") return fechaCorta(String(v));
  return String(v);
}

const num = (n: number) => n.toLocaleString("es-AR", { maximumFractionDigits: 1 });

/** Lo que dijo que tarda contra lo que viene tardando. */
function PlazoEntrega({ informado, real }: { informado: number | null; real: Fila["plazo"] }) {
  const extra = real && informado != null ? Math.round((real.total - informado) * 10) / 10 : null;
  return (
    <section className="space-y-2" aria-label="Plazo de entrega">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-40">Cuánto tarda</h3>
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-2xl bg-wash p-3"><p className="text-xs text-ink-40">Informado</p><p className="text-lg font-semibold tabular-nums">{informado != null ? dias(informado) : "Sin cargar"}</p></div>
        <div className={cn("rounded-2xl p-3", extra == null ? "bg-wash" : extra > 0 ? "bg-snow-red" : "bg-snow-green")}>
          <p className="text-xs text-ink-40">Real promedio</p>
          <p className="text-lg font-semibold tabular-nums">{real ? `${num(real.total)} ${real.total === 1 ? "día" : "días"}` : "Sin datos"}</p>
        </div>
      </div>
      <p className="text-xs text-ink-60">{real
        ? <>Del pedido a la llegada, sobre {real.pedidos} {real.pedidos === 1 ? "compra" : "compras"}{real.pedidos > 1 && ` (entre ${real.minimo} y ${real.maximo} días)`}: {num(real.preparacion)} de preparación y {num(real.envio)} de envío.{extra != null && extra > 0 && <b className="text-[#c0392b]"> Tarda {num(extra)} más de lo que informó.</b>}</>
        : "Se calcula solo con las compras recibidas que tengan cargada la fecha de despacho."}</p>
    </section>
  );
}

function Dato({ etiqueta, valor, ancho }: { etiqueta: string; valor: React.ReactNode; ancho?: boolean }) {
  return (
    <div className={cn(ancho && "col-span-2")}>
      <dt className="text-xs text-ink-40">{etiqueta}</dt>
      <dd className="mt-0.5 break-words">{valor ?? <span className="text-ink-40">—</span>}</dd>
    </div>
  );
}

/** Ficha de vista rápida (solo lectura). Respeta los campos ocultos y las etiquetas de la empresa. */
export function FichaProveedor({ proveedor: p, campos, fijos, puedeEscribir, onEditar }: { proveedor: Fila; campos: CampoDef[]; fijos: FijoCfg[]; puedeEscribir: boolean; onEditar: () => void }) {
  const cfg = new Map(fijos.map((f) => [f.clave, f]));
  const extras = [...new Set(campos.map((c) => seccionDeGrupo(c.grupo)))].filter((g) => !(SECCIONES_FIJAS as readonly string[]).includes(g));
  extras.sort((a, b) => (a === GRUPO_DEFECTO ? 1 : 0) - (b === GRUPO_DEFECTO ? 1 : 0));
  const secciones = [...SECCIONES_FIJAS, ...extras].map((titulo) => ({
    titulo,
    items: [
      ...FIJOS_PROVEEDOR.filter((f) => f.seccion === titulo && !(f.clave === "plazo_pago_dias" && leerVencimientos((p.campos_extra as Record<string, unknown> | null)?.[CLAVE_VENCIMIENTOS]).length) && f.clave !== "nombre" && f.clave !== "observaciones" && cfg.get(f.clave)?.oculto !== true).map((f) => (
        <Dato key={f.clave} etiqueta={cfg.get(f.clave)?.etiqueta || f.etiqueta} valor={valorFijo(f.clave, p)} ancho={f.clave === "direccion"} />
      )),
      ...(titulo === "Condiciones comerciales" && leerVencimientos((p.campos_extra as Record<string, unknown> | null)?.[CLAVE_VENCIMIENTOS]).length
        ? [<Dato key="venc" etiqueta="Vencimientos" valor={resumenVencimientos(leerVencimientos((p.campos_extra as Record<string, unknown>)[CLAVE_VENCIMIENTOS]))} ancho />] : []),
      ...campos.filter((c) => seccionDeGrupo(c.grupo) === titulo).map((c) => <Dato key={c.clave} etiqueta={c.etiqueta} valor={valorPropio(c, p)} />),
      // Mismo orden que el formulario: la condición cambiaria y, al final, las observaciones.
      ...(titulo === "Condiciones comerciales" ? [
        <Dato key="cotiza_usd" etiqueta="Cotiza en dólares" valor={!p.cotiza_usd ? "No" : p.dolar_tipo === "acordado" ? `Sí · acordado ${formatPesos(Number(p.dolar_acordado))}` : `Sí · ${nombreDolar(reglaDolar(p))}`} />,
        ...(cfg.get("observaciones")?.oculto !== true ? [<Dato key="observaciones" etiqueta={cfg.get("observaciones")?.etiqueta || "Observaciones"} valor={valorFijo("observaciones", p)} ancho />] : []),
      ] : []),
    ],
  })).filter((s) => s.items.length > 0);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 space-y-6 overflow-auto px-6 pb-6">
        <div className="flex items-center gap-3 rounded-2xl bg-wash p-4">
          <span className={cn("rounded-full px-2 py-0.5 text-xs", p.estado === "activo" ? "bg-snow-green" : "bg-white")}>{p.estado === "activo" ? "Activo" : "Inactivo"}</span>
          <div className="ml-auto text-right">
            <p className="text-xs text-ink-40">Deuda pendiente</p>
            <p className="font-semibold tabular-nums">{p.deuda > 0 ? formatARS(p.deuda) : "Sin deuda"}</p>
            {p.deuda > 0 && p.proximo_vencimiento && <p className="text-xs text-ink-40">vence {fechaCorta(p.proximo_vencimiento)}</p>}
          </div>
        </div>
        <PlazoEntrega informado={p.plazo_entrega_dias} real={p.plazo} />
        {secciones.map((s) => (
          <section key={s.titulo} className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-40">{s.titulo}</h3>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3">{s.items}</dl>
          </section>
        ))}
      </div>
      {puedeEscribir && (
        <div className="flex items-center justify-end border-t border-line px-6 py-4">
          <button onClick={onEditar} className="flex h-10 items-center gap-2 rounded-lg bg-ink px-5 font-medium text-white"><Pencil className="size-4" /> Editar proveedor</button>
        </div>
      )}
    </div>
  );
}
