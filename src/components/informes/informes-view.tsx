"use client";
import { motion } from "motion/react";
import { ChartColumn, FileSpreadsheet, FileText } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import type { Empresa } from "@/components/control/control-view";
import { DatePicker } from "@/components/ui/date-picker";
import { inputCls } from "@/components/ui/fields";
import { Select } from "@/components/ui/select";
import { Empty, PageHeader, Segmented, Stat, btnGhost, btnPrimary, td, th } from "@/components/ui/page";
import { ESTADOS, PERIODOS, desdeDe, nombreMes, porciento, resumir, type PedidoInforme, type Resumen } from "@/lib/informes";
import { fechaCorta, fechaLarga, formatARS, formatNum } from "@/lib/format";
import { cn } from "@/lib/utils";
import { METODOS, type Metodo } from "@/lib/valuacion";
import { ComprasPorFecha } from "./compras-fecha";
import { informeExcel, informePdf, tablaCMV, tablaDetalle, tablasResumen, tablaValuacion } from "./exportar";
import { calcularCMV } from "./cmv";
import { ValuacionStock, valuarTodo, type Periodo } from "./valuacion-stock";
import type { ProductoStock } from "@/lib/capas";

// Paleta validada para daltonismo; el color sigue siempre al mismo concepto.
const SERIES = [["neto", "Productos", "#2a78d6"], ["envio", "Envío", "#eb6834"], ["iva", "IVA", "#1baf7a"], ["otros", "Otros cargos", "#4a3aa7"]] as const;
const cant = (n: number) => formatNum(n, n % 1 ? 2 : 0);
const der = td + " text-right tabular-nums", cab = th + " text-right";

export function InformesView({ pedidos, stock, hoy, empresa }: { stock: ProductoStock[]; pedidos: PedidoInforme[]; hoy: string; empresa: Empresa }) {
  const [vista, setVista] = useState<"resumen" | "fechas" | "stock">("resumen");
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");
  const [numero, setNumero] = useState("");
  const [antiguas, setAntiguas] = useState(false);
  const [metodo, setMetodo] = useState<Metodo>("ultimo");
  const [ventas, setVentas] = useState<Record<string, string>>({});
  const [cmv, setCmv] = useState<Periodo>({ modo: "periodo", desde: `${hoy.slice(0, 7)}-01`, hasta: hoy });
  const [periodo, setPeriodo] = useState("12m");
  const [proveedor, setProveedor] = useState("");
  const [estado, setEstado] = useState("todas");
  const [generando, setGenerando] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const proveedores = useMemo(() => [...new Map(pedidos.map((p) => [p.proveedorId, p.proveedor]))].sort((a, b) => a[1].localeCompare(b[1])), [pedidos]);
  const r = useMemo(() => {
    // Buscar por número ignora los demás filtros; las fechas elegidas a mano reemplazan al período.
    if (numero) return resumir(pedidos.filter((p) => p.numero === Number(numero)));
    const min = desde || hasta ? desde : desdeDe(periodo, hoy);
    return resumir(pedidos.filter((p) => p.fecha >= min && (!hasta || p.fecha <= hasta) && (!proveedor || p.proveedorId === proveedor) && (estado === "todas" || p.estado === "recibido")));
  }, [pedidos, periodo, desde, hasta, numero, proveedor, estado, hoy]);
  const etiqueta = numero ? `Pedido #${numero.padStart(5, "0")}` : desde || hasta ? `${desde ? `Desde ${fechaLarga(desde)}` : ""} ${hasta ? `hasta ${fechaLarga(hasta)}` : ""}`.trim() : PERIODOS.find(([v]) => v === periodo)![1];
  const alcance = vista === "stock" ? { empresa, hoy, periodo: cmv.modo === "periodo" ? `Del ${fechaLarga(cmv.desde)} al ${fechaLarga(cmv.hasta)}` : "Stock actual", proveedor: METODOS.find(([v]) => v === metodo)![1] }
    : { empresa, hoy, periodo: etiqueta, proveedor: numero ? "Búsqueda por número" : proveedores.find(([id]) => id === proveedor)?.[1] ?? "Todos los proveedores" };
  const hayDatos = vista === "stock" ? stock.length > 0 : r.pedidos.length > 0;
  const tablas = () => { if (vista === "stock" && cmv.modo === "periodo") { const c = calcularCMV(stock, metodo, cmv.desde, cmv.hasta); return [tablaCMV(c.filas, c.total)]; }
    return (vista === "stock" ? [tablaValuacion(valuarTodo(stock, metodo, ventas), METODOS.find(([v]) => v === metodo)![1])] : vista === "fechas" ? [tablaDetalle(r)] : tablasResumen(r)); };

  const exportar = async (formato: "pdf" | "excel") => {
    setGenerando(formato); setError(null);
    try { await (formato === "pdf" ? informePdf : informeExcel)(tablas(), alcance); }
    catch { setError("No pudimos generar el archivo. Probá de nuevo."); }
    setGenerando(null);
  };

  return (
    <>
      <PageHeader title="Informes de compras" subtitle="Cuánto comprás, a quién, qué te cuesta de verdad y qué viene fallado."
        action={<div className="flex gap-2">
          <button type="button" disabled={!hayDatos || !!generando} onClick={() => void exportar("excel")} className={btnGhost + " bg-wash disabled:opacity-50"}><FileSpreadsheet className="size-4" /> {generando === "excel" ? "Generando…" : "Excel"}</button>
          <button type="button" disabled={!hayDatos || !!generando} onClick={() => void exportar("pdf")} className={btnPrimary + " disabled:opacity-50"}><FileText className="size-4" /> {generando === "pdf" ? "Generando…" : "Informe PDF"}</button>
        </div>} />
      {error && <p role="alert" className="rounded-xl bg-snow-red px-4 py-2 text-sm text-[#c0392b]">{error}</p>}

      <Segmented id="vista" value={vista} onChange={setVista} options={[["resumen", "Resumen"], ["fechas", "Compras por fecha"], ["stock", "Valuación de stock"]]} />

      {vista !== "stock" && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <div className="w-44"><input type="search" inputMode="numeric" aria-label="Buscar por número de pedido" placeholder="Buscar pedido N°" value={numero} onChange={(e) => setNumero(e.target.value.replace(/\D/g, "").slice(0, 7))} className={inputCls + " h-9"} /></div>
            {!numero && <>
              <Segmented id="periodo" value={desde || hasta ? "" : periodo} onChange={(v) => { setPeriodo(v); setDesde(""); setHasta(""); }} options={PERIODOS.map(([v, l]) => [v, l] as [string, string])} />
              <label className="flex items-center gap-2 text-xs text-ink-60">Desde <DatePicker aria-label="Desde" value={desde} onChange={setDesde} className="w-36" /></label>
              <label className="flex items-center gap-2 text-xs text-ink-60">Hasta <DatePicker aria-label="Hasta" value={hasta} onChange={setHasta} className="w-36" /></label>
              {(desde || hasta) && <button type="button" onClick={() => { setDesde(""); setHasta(""); }} className={btnGhost}>Limpiar fechas</button>}
            </>}
          </div>
          {!numero && <div className="flex flex-wrap items-center gap-3">
            <Segmented id="alcance" value={estado} onChange={setEstado} options={[["todas", "Todas las compras"], ["recibidas", "Solo recibidas"]]} />
            <div className="w-60"><Select aria-label="Proveedor" placeholder={null} value={proveedor} onChange={setProveedor} options={[["", "Todos los proveedores"], ...proveedores]} /></div>
            {vista === "fechas" && <Segmented id="orden" value={antiguas ? "asc" : "desc"} onChange={(v) => setAntiguas(v === "asc")} options={[["desc", "Más nuevas primero"], ["asc", "Más viejas primero"]]} />}
          </div>}
        </div>
      )}

      {vista === "stock" ? (
        stock.length ? <ValuacionStock productos={stock} metodo={metodo} onMetodo={setMetodo} ventas={ventas} onVentas={setVentas} periodo={cmv} onPeriodo={setCmv} />
          : <Empty icon={ChartColumn} title="Todavía no hay mercadería en stock" text="Cuando un pedido pase el control de calidad, aparece acá." />
      ) : !r.pedidos.length ? (
        <Empty icon={ChartColumn} title={numero ? `No hay un pedido #${numero}` : "Sin compras en este período"} text={numero ? "Revisá el número. Los pedidos eliminados no aparecen." : "Cambiá las fechas o el proveedor para ver datos."}>
          <Link href="/pedidos/nuevo" className={btnGhost + " mx-auto bg-wash"}>Crear un pedido</Link>
        </Empty>
      ) : vista === "fechas" ? (
        <ComprasPorFecha r={r} antiguasPrimero={antiguas} />
      ) : (
        <>
          {/* Productos + Envíos + otros + IVA recuperable = Total. El IVA no recuperable ya va dentro de Productos. */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            <Stat i={0} tone="blue" label="Total de compras" value={formatARS(r.total)} hint={`${r.pedidos.length} pedidos · ${cant(r.unidades)} unidades · promedio ${formatARS(r.ticket)}`} />
            <Stat i={1} label="Productos" value={formatARS(r.neto)} hint={`${cant(r.unidades)} unidades · sin envíos ni IVA discriminado`} />
            <Stat i={2} label="Envíos + otros cargos" value={formatARS(r.envio + r.otros)} hint={`Envíos ${formatARS(r.envio)} · otros ${formatARS(r.otros)} · ${porciento(r.neto > 0 ? (r.envio + r.otros) / r.neto : 0)} sobre los productos`} />
            <TarjetaIva recuperable={r.iva} noRecuperable={r.ivaNoRec} />
            <Stat i={4} tone={r.pendiente > 0 ? "red" : "green"} label="Pendiente de pago" value={formatARS(r.pendiente)} hint={`Pagado ${formatARS(r.pagado)}`} />
          </div>

          <Meses r={r} />

          <div className="grid gap-4 xl:grid-cols-2">
            <Caja titulo="Por proveedor">
              <ul className="space-y-3">
                {r.proveedores.map((p) => (
                  <li key={p.id} className="text-sm">
                    <div className="flex gap-2"><b className="min-w-0 truncate font-medium">{p.proveedor}</b><span className="ml-auto tabular-nums">{formatARS(p.total)}</span><span className="w-12 text-right text-ink-40 tabular-nums">{porciento(p.total / (r.total || 1))}</span></div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-black/5"><motion.span initial={{ width: 0 }} animate={{ width: `${(p.total / (r.proveedores[0].total || 1)) * 100}%` }} transition={{ duration: 0.8 }} className="block h-full rounded-full bg-[#2a78d6]" /></div>
                    <p className="mt-1 text-xs text-ink-40">{p.pedidos} {p.pedidos === 1 ? "pedido" : "pedidos"} · envío {formatARS(p.envio)}{p.pendiente > 0 && ` · pendiente ${formatARS(p.pendiente)}`}{p.falladas > 0 && ` · ${cant(p.falladas)} falladas`}</p>
                  </li>
                ))}
              </ul>
            </Caja>
            <Caja titulo="Reclamos" extra={<Link href="/reclamos" className="text-xs text-ink-60 underline">Ver reclamos</Link>}>
              <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2">
                <p><b className="text-2xl font-semibold tabular-nums">{porciento(r.reclamos.tasa)}</b><span className="ml-2 text-sm text-ink-60">de falla</span></p>
                <p className="text-sm text-ink-60">{cant(r.reclamos.falladas)} falladas de {cant(r.reclamos.controladas)} controladas · {r.reclamos.casos} reclamos</p>
              </div>
              <dl className="mt-3 space-y-1.5 text-sm">
                {([["Reclamo abierto", r.reclamos.abierto, "○"], ["Repuesto por el proveedor", r.reclamos.repuesto, "✓"], ["Plata devuelta", r.reclamos.reintegrado, "↩"], ["Pérdida", r.reclamos.perdida, "✕"]] as const).map(([l, v, icono]) => (
                  <div key={l} className={cn("flex gap-2 rounded-lg bg-white px-3 py-2", l === "Pérdida" && v > 0 && "bg-snow-red font-semibold text-[#c0392b]")}><span aria-hidden className="w-4 text-center">{icono}</span><dt>{l}</dt><dd className="ml-auto tabular-nums">{formatARS(v)}</dd></div>
                ))}
              </dl>
            </Caja>
          </div>

          <Tabla titulo="Por producto" ayuda="Costo real = mercadería sin IVA + envío y otros cargos, por unidad.">
            <thead><tr><th className={th}>Producto</th><th className={cab}>Unidades</th><th className={cab}>Mercadería</th><th className={cab}>IVA</th><th className={cab}>Envío</th><th className={cab}>Último precio</th><th className={cab}>Variación</th><th className={cab}>Costo real</th><th className={cab}>Falladas</th></tr></thead>
            <tbody>{r.productos.map((p) => (
              <tr key={p.producto} className="border-t border-line hover:bg-black/[.03]">
                <td className={td + " font-medium"}>{p.producto}</td><td className={der}>{cant(p.unidades)}</td><td className={der}>{formatARS(p.neto)}</td><td className={der}>{formatARS(p.iva)}</td><td className={der}>{formatARS(p.envio)}</td><td className={der}>{formatARS(p.ultimoPrecio)}</td>
                <td className={cn(der, p.variacion != null && p.variacion > 0 && "text-[#c0392b]", p.variacion != null && p.variacion < 0 && "text-[#15803d]")}>{p.variacion == null ? "—" : `${p.variacion > 0 ? "▲ " : p.variacion < 0 ? "▼ " : ""}${porciento(Math.abs(p.variacion))}`}</td>
                <td className={der + " font-semibold"}>{formatARS(p.costoReal)}</td><td className={der}>{p.falladas ? cant(p.falladas) : "—"}</td>
              </tr>
            ))}</tbody>
          </Tabla>

          <Tabla titulo="Detalle de pedidos">
            <thead><tr><th className={th}>N°</th><th className={th}>Fecha</th><th className={th}>Proveedor</th><th className={th}>Estado</th><th className={cab}>Mercadería</th><th className={cab}>IVA</th><th className={cab}>Envío</th><th className={cab}>Total</th><th className={cab}>Pendiente</th></tr></thead>
            <tbody>{r.pedidos.map((d) => (
              <tr key={d.p.id} className="border-t border-line hover:bg-black/[.03]">
                <td className={td}><Link href={`/pedidos/${d.p.id}`} className="underline">#{String(d.p.numero).padStart(5, "0")}</Link></td><td className={td}>{fechaCorta(d.p.fecha)}</td><td className={td}>{d.p.proveedor}</td><td className={td}>{ESTADOS[d.p.estado]}</td>
                <td className={der}>{formatARS(d.neto)}</td><td className={der}>{formatARS(d.iva)}</td><td className={der}>{formatARS(d.envio)}</td><td className={der + " font-semibold"}>{formatARS(d.p.total)}</td><td className={cn(der, d.saldo > 0 && "text-[#c0392b]")}>{d.saldo > 0 ? formatARS(d.saldo) : "Pagado"}</td>
              </tr>
            ))}</tbody>
          </Tabla>
        </>
      )}
    </>
  );
}

function Caja({ titulo, extra, children }: { titulo: string; extra?: React.ReactNode; children: React.ReactNode }) {
  return <section aria-label={titulo} className="rounded-card bg-wash p-4"><div className="mb-3 flex items-center"><h2 className="font-semibold">{titulo}</h2><span className="ml-auto">{extra}</span></div>{children}</section>;
}
function Tabla({ titulo, ayuda, children }: { titulo: string; ayuda?: string; children: React.ReactNode }) {
  return <section aria-label={titulo} className="rounded-card bg-wash p-2"><div className="px-2 py-2"><h2 className="font-semibold">{titulo}</h2>{ayuda && <p className="text-xs text-ink-40">{ayuda}</p>}</div><div className="overflow-x-auto"><table className="w-full min-w-[860px]">{children}</table></div></section>;
}

/** Barras apiladas por mes: de qué está hecho lo que se gastó. */
/** IVA de las compras, separado entre el que se toma como crédito y el que queda en el costo. */
function TarjetaIva({ recuperable, noRecuperable }: { recuperable: number; noRecuperable: number }) {
  const total = recuperable + noRecuperable;
  const partes = [["IVA recuperable", "Crédito fiscal computable", recuperable, "#2a78d6"], ["IVA no recuperable", "Ya incluido en Productos (compras sin crédito)", noRecuperable, "#d97706"]] as const;
  return (
    <motion.div initial={{ opacity: 0.5, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.18, duration: 0.5 }} className="rounded-card bg-[#e5ecf6] px-5 py-[18px]">
      <div className="font-semibold">IVA de compras</div>
      <div className="text-2xl font-semibold leading-9 tabular-nums">{formatARS(total)}</div>
      <dl className="mt-2 space-y-2 border-t border-black/10 pt-2">
        {partes.map(([nombre, ayuda, monto, color]) => (
          <div key={nombre} className="flex items-center justify-between gap-2">
            <dt className="text-xs font-semibold"><i className="mr-1.5 inline-block size-2 rounded-sm" style={{ background: color }} />{nombre}<span className="block font-normal text-ink-60">{ayuda}</span></dt>
            <dd className="text-sm font-semibold tabular-nums">{formatARS(monto)}</dd>
          </div>
        ))}
      </dl>
      {total > 0 && (
        <div aria-hidden className="mt-2 flex h-2 gap-1">
          {partes.map(([nombre, , monto, color]) => monto > 0 && <motion.span key={nombre} initial={{ flexGrow: 0 }} animate={{ flexGrow: monto / total }} transition={{ duration: 0.8 }} className="basis-0 rounded-full" style={{ background: color }} />)}
        </div>
      )}
    </motion.div>
  );
}

function Meses({ r }: { r: Resumen }) {
  // El recuadro va fuera de la zona con scroll y se ubica sin pasarse de los bordes: así nunca queda cortado.
  const [sobre, setSobre] = useState<{ mes: string; x: number } | null>(null);
  const tope = Math.max(...r.meses.map((m) => m.total), 1);
  const series = SERIES.filter(([k]) => r.meses.some((m) => m[k] > 0));
  const elegido = r.meses.find((m) => m.mes === sobre?.mes);
  const mostrar = (mes: string, columna: HTMLElement) => {
    const zona = columna.parentElement!, ancho = 176;
    const centro = columna.offsetLeft - zona.offsetLeft + columna.offsetWidth / 2 - zona.scrollLeft;
    setSobre({ mes, x: Math.max(0, Math.min(centro - ancho / 2, zona.clientWidth - ancho)) });
  };
  return (
    <Caja titulo="Compras por mes" extra={<span className="flex flex-wrap gap-3 text-xs text-ink-60">{series.map(([k, l, c]) => <span key={k} className="flex items-center gap-1.5"><i className="size-2 rounded-sm" style={{ background: c }} />{l}</span>)}</span>}>
      <div className="relative">
        {elegido && (
          <div role="tooltip" style={{ left: sobre!.x }} className="pointer-events-none absolute top-0 z-10 w-44 rounded-lg border border-line bg-white p-2 text-xs shadow-lg">
            <b>{nombreMes(elegido.mes)} · {elegido.pedidos} {elegido.pedidos === 1 ? "pedido" : "pedidos"}</b>
            {series.map(([k, l, c]) => <span key={k} className="flex items-center gap-1.5"><i className="size-2 rounded-sm" style={{ background: c }} />{l}<span className="ml-auto tabular-nums">{formatARS(elegido[k])}</span></span>)}
          </div>
        )}
        <div onScroll={(e) => { const c = sobre && e.currentTarget.querySelector<HTMLElement>(`[data-mes="${sobre.mes}"]`); if (c) mostrar(sobre.mes, c); }} className="flex h-80 items-end gap-3 overflow-x-auto pt-32">
          {r.meses.map((m) => (
            <div key={m.mes} data-mes={m.mes} tabIndex={0} onMouseEnter={(e) => mostrar(m.mes, e.currentTarget)} onMouseLeave={() => setSobre(null)} onFocus={(e) => mostrar(m.mes, e.currentTarget)} onBlur={() => setSobre(null)}
              aria-label={`${nombreMes(m.mes)}: ${formatARS(m.total)}`} className="flex h-full min-w-[4.75rem] max-w-24 flex-1 flex-col items-center justify-end outline-none">
              <span className="mb-1 text-xs font-medium tabular-nums">{formatARS(m.total)}</span>
              <motion.div initial={{ height: 0 }} animate={{ height: `${(m.total / tope) * 100}%` }} transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }} className={cn("flex w-10 flex-col-reverse gap-0.5 overflow-hidden rounded-t", sobre?.mes === m.mes && "brightness-110")}>
                {series.map(([k, , c]) => m[k] > 0 && <span key={k} style={{ flexGrow: m[k], background: c }} />)}
              </motion.div>
              <span className="mt-1 text-xs text-ink-40">{nombreMes(m.mes)}</span>
            </div>
          ))}
        </div>
      </div>
    </Caja>
  );
}
