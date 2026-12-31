"use client";
import { motion } from "motion/react";
import { CircleHelp, Eye } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Segmented } from "@/components/ui/page";
import { Tooltip } from "@/components/ui/tooltip";
import { desempeno, distribucion, etapaDe, mesesAtras, MINIMO, PESOS, type Etapa, type Indicador, type PedidoDesempeno } from "@/lib/desempeno";
import { diasEntre, hoyAR } from "@/lib/fechas";
import { cn } from "@/lib/utils";
import { Bloque } from "./bloque";

const num = (n: number, dec = 1) => n.toLocaleString("es-AR", { maximumFractionDigits: dec });
const pct = (n: number) => `${num(n)}%`;
const enDias = (n: number) => `${num(n)} ${n === 1 ? "día" : "días"}`;
const fecha = (iso: string) => new Date(iso + "T00:00:00").toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" });
const mesCorto = (m: string) => new Date(m + "-01T00:00:00").toLocaleDateString("es-AR", { month: "short", year: "2-digit" });

const faltan = (i: Indicador) => `Se muestra desde ${MINIMO} casos (hay ${i.n})`;
const ver = (i: Indicador, formato: (n: number) => string) => (i.valor == null ? null : formato(i.valor));

function Ayuda({ texto }: { texto: string }) {
  return (
    <Tooltip texto={texto}>
      <button type="button" aria-label={texto} className="grid size-5 place-items-center rounded-full text-ink-40 hover:text-ink"><CircleHelp className="size-3.5" /></button>
    </Tooltip>
  );
}

function Fila({ etiqueta, ayuda, valor, sinDato }: { etiqueta: string; ayuda: string; valor: string | null; sinDato?: string }) {
  return (
    <div className="flex items-center gap-1 border-b border-black/5 py-1.5 last:border-0 sm:col-span-2">
      <span className="text-ink-60">{etiqueta}</span><Ayuda texto={ayuda} />
      {valor != null ? <b className="ml-auto font-semibold tabular-nums">{valor}</b>
        : <span className="ml-auto text-right text-xs text-ink-40">{sinDato ?? "Sin datos"}</span>}
    </div>
  );
}

function Tarjeta({ titulo, valor, detalle, i, children }: { titulo: string; valor?: string | null; detalle: string; i: number; children?: React.ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0, y: 24, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1 }} whileHover={{ y: -4 }}
      transition={{ type: "spring", stiffness: 340, damping: 20, delay: i * 0.05 }} className="flex flex-col items-center gap-1 rounded-2xl border border-line bg-white p-4 text-center">
      <p className="text-xs font-medium text-ink-60">{titulo}</p>
      {children ?? <p className={cn("text-2xl font-semibold leading-8 tabular-nums", valor == null && "text-ink-40")}>{valor ?? "—"}</p>}
      <p className="text-xs text-ink-40">{detalle}</p>
    </motion.div>
  );
}

function Medidor({ valor }: { valor: number | null }) {
  const color = valor == null ? "transparent" : valor >= 85 ? "#0ca30c" : valor >= 65 ? "#c98500" : "#d03b3b";
  return (
    <svg viewBox="0 0 100 58" className="h-14 w-24" role="img" aria-label={valor == null ? "Sin datos suficientes" : `Confiabilidad ${num(valor, 0)} por ciento`}>
      <path d="M8 52 A42 42 0 0 1 92 52" fill="none" stroke="#ecebe9" strokeWidth="9" strokeLinecap="round" />
      <motion.path d="M8 52 A42 42 0 0 1 92 52" fill="none" stroke={color} strokeWidth="9" strokeLinecap="round"
        initial={{ pathLength: 0 }} animate={{ pathLength: (valor ?? 0) / 100 }} transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }} />
      <text x="50" y="52" textAnchor="middle" className="fill-ink text-[19px] font-semibold">{valor == null ? "—" : `${num(valor, 0)}%`}</text>
    </svg>
  );
}

/** Días reales (línea) contra prometidos (punteada), mes a mes. */
function Evolucion({ datos }: { datos: { mes: string; real: number; prometido: number | null }[] }) {
  const [sobre, setSobre] = useState<number | null>(null);
  if (!datos.length) return <p className="py-10 text-center text-ink-40 sm:col-span-2">Todavía no hay entregas para graficar.</p>;
  const W = 520, H = 190, izq = 30, abajo = 24, arriba = 14;
  const tope = Math.max(5, Math.ceil(Math.max(...datos.flatMap((d) => [d.real, d.prometido ?? 0])) * 1.2));
  const x = (i: number) => (datos.length === 1 ? (W + izq) / 2 : izq + 12 + (i * (W - izq - 36)) / (datos.length - 1));
  const y = (v: number) => arriba + (H - arriba - abajo) * (1 - v / tope);
  const linea = datos.map((d, i) => `${i ? "L" : "M"}${x(i)} ${y(d.real)}`).join(" ");
  const prometido = datos.flatMap((d, i) => (d.prometido == null ? [] : [`${x(i)} ${y(d.prometido)}`]));
  const activo = sobre == null ? null : datos[sobre];
  return (
    <div className="sm:col-span-2">
      <div className="mb-1 flex flex-wrap gap-4 text-xs text-ink-60">
        <span className="flex items-center gap-1.5"><i className="h-0.5 w-4 bg-[#2a78d6]" />Plazo real (días)</span>
        <span className="flex items-center gap-1.5"><i className="w-4 border-t-2 border-dashed border-[#eb6834]" />Plazo prometido</span>
        <span className="ml-auto tabular-nums" aria-live="polite">{activo ? `${mesCorto(activo.mes)}: real ${enDias(activo.real)}${activo.prometido != null ? ` · prometido ${enDias(activo.prometido)}` : ""}` : ""}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full rounded-xl bg-white" role="img" aria-label="Evolución del plazo de entrega" onPointerLeave={() => setSobre(null)}>
        {[0, 0.5, 1].map((f) => <g key={f}><line x1={izq} x2={W - 6} y1={y(tope * f)} y2={y(tope * f)} stroke="#ecebe9" /><text x={izq - 6} y={y(tope * f) + 3} textAnchor="end" className="fill-ink-40 text-[10px]">{num(tope * f, 0)}</text></g>)}
        {prometido.length > 1 ? <path d={`M${prometido.join(" L")}`} fill="none" stroke="#eb6834" strokeWidth="2" strokeDasharray="6 4" />
          : datos.map((d, i) => d.prometido != null && <line key={i} x1={x(i) - 18} x2={x(i) + 18} y1={y(d.prometido)} y2={y(d.prometido)} stroke="#eb6834" strokeWidth="2" strokeDasharray="6 4" />)}
        <motion.path d={linea} fill="none" stroke="#2a78d6" strokeWidth="2" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.9, ease: "easeOut" }} />
        {datos.map((d, i) => (
          <g key={d.mes} onPointerEnter={() => setSobre(i)}>
            <rect x={x(i) - 20} y={0} width={40} height={H} fill="transparent" />
            <circle cx={x(i)} cy={y(d.real)} r={sobre === i ? 6 : 4} fill="#2a78d6" stroke="#fff" strokeWidth="2" />
            {(datos.length <= 6 || sobre === i) && <text x={x(i)} y={y(d.real) - 10} textAnchor="middle" className="fill-ink text-[10px] font-medium">{num(d.real)}</text>}
            <text x={x(i)} y={H - 8} textAnchor="middle" className="fill-ink-40 text-[10px]">{datos.length <= 12 || i % 2 === 0 ? mesCorto(d.mes) : ""}</text>
          </g>
        ))}
      </svg>
    </div>
  );
}

const ETAPAS: [Etapa, string, string][] = [["proceso", "En proceso", "bg-wash"], ["camino", "En camino", "bg-snow-blue"], ["recibido", "Recibido", "bg-[#dcf3e1]"], ["control", "Control de calidad", "bg-snow-violet"]];

function Disponible({ p }: { p: PedidoDesempeno }) {
  if (!p.fecha_comprometida) return <span className="text-ink-40">Sin fecha prometida</span>;
  const atraso = diasEntre(p.fecha_comprometida, p.fecha_recepcion ?? hoyAR());
  return <>{fecha(p.fecha_comprometida)}{atraso > 0 && <b className="ml-1.5 whitespace-nowrap rounded-full bg-snow-red px-2 py-0.5 text-xs font-medium">{p.fecha_recepcion ? "Llegó" : "Atrasado"} {enDias(atraso)}{p.fecha_recepcion ? " tarde" : ""}</b>}</>;
}

function TablaPedidos({ pedidos, etapas }: { pedidos: PedidoDesempeno[]; etapas?: boolean }) {
  return (
    <div className="overflow-x-auto rounded-xl bg-white sm:col-span-2">
      <table className="w-full min-w-[560px] text-sm">
        <thead><tr className="text-left text-xs text-ink-40">{["Pedido", "Fecha", "Prometido", etapas ? "Estado" : "Llegó", etapas ? "Disponibilidad estimada" : "Fecha prometida", ""].map((h) => <th key={h} className="px-3 py-2 font-normal">{h}</th>)}</tr></thead>
        <tbody>
          {pedidos.map((p) => (
            <tr key={p.id} className="border-t border-line">
              <td className="px-3 py-2 tabular-nums">#{String(p.numero).padStart(5, "0")}</td>
              <td className="px-3 py-2 tabular-nums">{fecha(p.fecha)}</td>
              <td className="px-3 py-2">{p.plazo_comprometido != null ? enDias(p.plazo_comprometido) : "—"}</td>
              <td className="px-3 py-2">{etapas ? ETAPAS.find(([e]) => e === etapaDe(p))?.[1] : p.fecha_recepcion ? fecha(p.fecha_recepcion) : "—"}</td>
              <td className="px-3 py-2">{etapas || p.fecha_recepcion ? <Disponible p={p} /> : "—"}</td>
              <td className="px-3 py-2 text-right"><Link href={`/pedidos/${p.id}`} aria-label={`Ver pedido ${p.numero}`} className="inline-grid size-8 place-items-center rounded-lg text-ink-60 hover:bg-wash"><Eye className="size-4" /></Link></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const PERIODOS = [["3", "3 meses"], ["6", "6 meses"], ["12", "12 meses"], ["24", "24 meses"]] as const;

export function Seguimiento({ pedidos, informado }: { pedidos: PedidoDesempeno[]; informado: number | null }) {
  const [meses, setMeses] = useState<(typeof PERIODOS)[number][0]>("12");
  const d = desempeno(pedidos, mesesAtras(hoyAR(), Number(meses)));
  const { plazo, cumplimiento: c, calidad: q } = d;
  // Las compras en curso son de hoy: no dependen del período elegido.
  const enCurso = pedidos.filter((p) => etapaDe(p)).sort((a, b) => b.numero - a.numero);
  const sinPromesa = d.recibidos.filter((p) => !p.fecha_comprometida).length;
  const sinDespacho = d.recibidos.length - d.dias.length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Segmented id="periodo-desempeno" value={meses} onChange={setMeses} options={PERIODOS} />
        {d.recibidos.length < MINIMO && <p role="status" className="rounded-lg bg-snow-yellow px-3 py-1.5 text-xs">Datos insuficientes: hay {d.recibidos.length} {d.recibidos.length === 1 ? "pedido recibido" : "pedidos recibidos"} en el período y los indicadores se muestran desde {MINIMO}.</p>}
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <Tarjeta i={0} titulo="Confiabilidad general" detalle={`Plazo ${PESOS.plazo} · cantidad ${PESOS.cantidad} · calidad ${PESOS.calidad} · reclamos ${PESOS.reclamos}`}><Medidor valor={d.confiabilidad} /></Tarjeta>
        <Tarjeta i={1} titulo="Plazo real promedio" valor={ver(plazo.promedio, enDias)} detalle={informado != null ? `Informado: ${enDias(informado)}` : "Sin plazo informado"} />
        <Tarjeta i={2} titulo="Cumplimiento de entregas" valor={ver(c.plazo, pct)} detalle={`En plazo: ${c.plazo.hechos} de ${c.plazo.n}`} />
        <Tarjeta i={3} titulo="Unidades defectuosas" valor={ver(q.porcentaje, pct)} detalle={`${num(q.defectuosas, 0)} de ${num(q.unidades, 0)} u.`} />
        <Tarjeta i={4} titulo="Pedidos analizados" valor={String(d.recibidos.length)} detalle={d.ultima ? `Última compra: ${fecha(d.ultima)}` : "Sin compras recibidas"} />
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div className="min-w-0 space-y-4">
          <Bloque tema="envio" titulo="Indicadores logísticos">
            <div className="sm:col-span-2">
              <Fila etiqueta="Plazo informado" ayuda="El que está cargado hoy en la ficha." valor={informado != null ? enDias(informado) : null} sinDato="Sin cargar" />
              <Fila etiqueta="Plazo real promedio" ayuda="Suma de días reales ÷ cantidad de pedidos." valor={ver(plazo.promedio, enDias)} sinDato={faltan(plazo.promedio)} />
              <Fila etiqueta="Mediana" ayuda="Valor central de los plazos reales." valor={ver(plazo.mediana, enDias)} sinDato={faltan(plazo.mediana)} />
              <Fila etiqueta="Desvío estándar" ayuda="Cuánto varían los plazos respecto del promedio." valor={ver(plazo.desvio, enDias)} sinDato={faltan(plazo.desvio)} />
              <Fila etiqueta="Mínimo observado" ayuda="La entrega más rápida del período." valor={ver(plazo.minimo, enDias)} sinDato={faltan(plazo.minimo)} />
              <Fila etiqueta="Máximo observado" ayuda="La entrega más lenta del período." valor={ver(plazo.maximo, enDias)} sinDato={faltan(plazo.maximo)} />
              <Fila etiqueta="Demora promedio" ayuda="Días de más sobre la fecha prometida, en los pedidos que llegaron tarde." valor={ver(c.demora, enDias)} sinDato={faltan(c.demora)} />
              <Fila etiqueta="Plazo para planificar" ayuda="Promedio + 1,645 × desvío: cubre el 95 % de las veces." valor={ver(plazo.prudencial, enDias)} sinDato={faltan(plazo.prudencial)} />
            </div>
            {sinDespacho > 0 && <p className="text-xs text-ink-60 sm:col-span-2">{sinDespacho} sin fecha de despacho no cuentan para los plazos reales.</p>}
          </Bloque>
          <Bloque tema="minimos" titulo="Cumplimiento">
            <div className="sm:col-span-2">
              <Fila etiqueta="En plazo" ayuda="Pedidos que llegaron hasta la fecha prometida." valor={ver(c.plazo, pct)} sinDato={faltan(c.plazo)} />
              <Fila etiqueta="En cantidad" ayuda="Unidades recibidas ÷ unidades pedidas." valor={ver(c.cantidad, pct)} sinDato={faltan(c.cantidad)} />
              <Fila etiqueta="Integral" ayuda="Pedidos a tiempo y completos en la primera entrega." valor={ver(c.integral, pct)} sinDato={faltan(c.integral)} />
            </div>
            {sinPromesa > 0 && <p className="text-xs text-ink-60 sm:col-span-2">{sinPromesa} sin plazo prometido guardado no cuentan en plazo ni integral.</p>}
          </Bloque>
          <Bloque tema="pago" titulo="Calidad">
            <div className="sm:col-span-2">
              <Fila etiqueta="Unidades controladas" ayuda="Unidades que pasaron por Control de calidad." valor={num(q.unidades, 0)} />
              <Fila etiqueta="Unidades defectuosas" ayuda="Rechazadas en Control de calidad." valor={num(q.defectuosas, 0)} />
              <Fila etiqueta="Porcentaje defectuosas" ayuda="Rechazadas ÷ controladas." valor={ver(q.porcentaje, pct)} sinDato={faltan(q.porcentaje)} />
              <Fila etiqueta="Reclamos registrados" ayuda="Uno por producto con unidades rechazadas." valor={String(q.reclamos)} />
              <Fila etiqueta="Reclamos resueltos" ayuda="Repuestos o reintegrados." valor={q.reclamos ? `${q.resueltos} (${pct((q.resueltos / q.reclamos) * 100)})` : "0"} />
              <Fila etiqueta="Tiempo de resolución" ayuda="Promedio desde el control hasta el cierre del reclamo." valor={q.resolucion != null ? enDias(q.resolucion) : null} sinDato="Sin reclamos cerrados" />
            </div>
          </Bloque>
        </div>

        <div className="min-w-0 space-y-4">
          <Bloque tema="facturacion" titulo="Evolución del plazo de entrega"><Evolucion key={meses} datos={d.evolucion} /></Bloque>
          <Bloque tema="precios" titulo="Distribución de plazos">
            {d.dias.length < MINIMO ? <p className="py-4 text-center text-ink-40 sm:col-span-2">Se muestra desde {MINIMO} entregas (hay {d.dias.length}).</p> : (
              <ul className="space-y-2 sm:col-span-2">
                {distribucion(d.dias, informado).map((t, i) => (
                  <li key={t.etiqueta} className="grid grid-cols-[110px_1fr_70px] items-center gap-3 text-sm">
                    <span className="text-ink-60">{t.etiqueta}</span>
                    <span className="h-3 rounded-full bg-white"><motion.span className="block h-full rounded-full" style={{ background: ["#0ca30c", "#fab219", "#ec835a", "#d03b3b"][i] }} initial={{ width: 0 }} animate={{ width: `${t.porcentaje}%` }} transition={{ type: "spring", stiffness: 120, damping: 18, delay: i * 0.08 }} /></span>
                    <span className="text-right tabular-nums">{pct(t.porcentaje)} <span className="text-ink-40">({t.n})</span></span>
                  </li>
                ))}
              </ul>
            )}
          </Bloque>
          <Bloque tema="minimos" titulo="Compras en curso">
            <div className="grid grid-cols-2 gap-2 sm:col-span-2 md:grid-cols-4">
              {ETAPAS.map(([e, l, fondo]) => {
                const de = enCurso.filter((p) => etapaDe(p) === e);
                return (
                  <motion.div key={e} whileHover={{ y: -3, scale: 1.02 }} className={cn("rounded-xl p-3", fondo)}>
                    <p className="text-xs text-ink-60">{l}</p>
                    <p className="text-xl font-semibold tabular-nums">{de.length}</p>
                    <p className="text-xs text-ink-40">{num(de.flatMap((p) => p.items).reduce((s, i) => s + i.cantidad, 0), 0)} u.</p>
                  </motion.div>
                );
              })}
            </div>
            {enCurso.length ? <TablaPedidos pedidos={enCurso} etapas /> : <p className="text-center text-ink-40 sm:col-span-2">No hay compras en curso.</p>}
          </Bloque>
          <Bloque tema="otros" titulo="Historial de pedidos">
            {d.pedidos.length ? <TablaPedidos pedidos={[...d.pedidos].sort((a, b) => b.numero - a.numero)} /> : <p className="text-center text-ink-40 sm:col-span-2">No hay pedidos en el período.</p>}
          </Bloque>
        </div>
      </div>
    </div>
  );
}
