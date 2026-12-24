"use client";
import { motion } from "motion/react";
import { Percent } from "lucide-react";
import { useMemo, useState } from "react";
import { CountUp } from "@/components/ui/count-up";
import { Empty, PageHeader, Segmented, Stat, td, th } from "@/components/ui/page";
import { formatARS, mesLabel } from "@/lib/format";

type Fila = { mes: string; tipo: string; recuperable: boolean; monto: number };
const TIPO_LABEL: Record<string, string> = { iva: "IVA", percepcion_iva: "Percepción IVA", percepcion_iibb: "Percepción IIBB", percepcion_ganancias: "Percepción Ganancias", otro: "Otros" };

export function ImpuestosView({ filas }: { filas: Fila[] }) {
  const meses = useMemo(() => [...new Set(filas.map((f) => f.mes))].sort(), [filas]);
  const [mes, setMes] = useState<string>(meses.at(-1) ?? "");
  const [vista, setVista] = useState("mes");

  const sel = filas.filter((f) => vista === "todo" || f.mes === mes);
  const suma = (xs: Fila[]) => xs.reduce((s, f) => s + f.monto, 0);
  const credito = suma(sel.filter((f) => f.recuperable));
  const costo = suma(sel.filter((f) => !f.recuperable));
  const porTipo = Object.entries(Object.groupBy(sel, (f) => f.tipo + (f.recuperable ? "|r" : "|n")))
    .map(([k, xs]) => ({ k, tipo: k.split("|")[0], rec: k.endsWith("|r"), monto: suma(xs ?? []) })).sort((a, b) => b.monto - a.monto);
  const serie = meses.slice(-12).map((m) => ({ m, rec: suma(filas.filter((f) => f.mes === m && f.recuperable)), no: suma(filas.filter((f) => f.mes === m && !f.recuperable)) }));
  const max = Math.max(...serie.map((s) => s.rec + s.no), 1);

  if (filas.length === 0) return (<><PageHeader title="Impuestos" subtitle="IVA crédito fiscal y percepciones" />
    <Empty icon={Percent} title="Todavía no hay impuestos" text="Aparecen solos cuando confirmás pedidos con IVA o percepciones." /></>);

  return (
    <>
      <PageHeader title="Impuestos" subtitle="IVA crédito fiscal y percepciones de tus compras confirmadas"
        action={<div className="flex items-center gap-2">
          <Segmented id="vista-imp" value={vista} onChange={setVista} options={[["mes", "Por mes"], ["todo", "Acumulado"]]} />
          {vista === "mes" && <select aria-label="Mes" value={mes} onChange={(e) => setMes(e.target.value)} className="h-10 rounded-lg border border-line bg-white px-3">{[...meses].reverse().map((m) => <option key={m} value={m}>{mesLabel(m)}</option>)}</select>}
        </div>} />
      <div className="grid grid-cols-3 gap-4">
        <Stat i={0} tone="green" label="A favor (recuperable)" value={<CountUp value={credito} prefix="$" />} hint="Crédito fiscal y percepciones a computar" />
        <Stat i={1} tone="red" label="Costo (no recuperable)" value={<CountUp value={costo} prefix="$" />} hint="Se suma al costo real de la mercadería" />
        <Stat i={2} tone="violet" label="Total de impuestos" value={<CountUp value={credito + costo} prefix="$" />} />
      </div>
      <div className="grid grid-cols-[1fr_380px] gap-4">
        <section className="rounded-card bg-wash p-5">
          <h2 className="mb-4 font-semibold">Últimos meses</h2>
          <div className="flex h-48 items-end gap-3" role="img" aria-label="Impuestos por mes">
            {serie.map((s, i) => (
              <button key={s.m} onClick={() => { setVista("mes"); setMes(s.m); }} className="group flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${mesLabel(s.m)}: ${formatARS(s.rec + s.no)}`}>
                <div className="flex w-full flex-1 flex-col justify-end">
                  <motion.div initial={{ height: 0 }} animate={{ height: `${(s.no / max) * 100}%` }} transition={{ duration: 0.8, delay: i * 0.05 }} className="w-full rounded-t-md bg-snow-red" />
                  <motion.div initial={{ height: 0 }} animate={{ height: `${(s.rec / max) * 100}%` }} transition={{ duration: 0.8, delay: i * 0.05 }} className={`w-full bg-snow-green ${s.no ? "" : "rounded-t-md"} group-hover:opacity-80`} />
                </div>
                <span className={`text-[11px] ${vista === "mes" && s.m === mes ? "font-semibold text-ink" : "text-ink-40"}`}>{mesLabel(s.m).split(" ")[0]}</span>
              </button>
            ))}
          </div>
          <div className="mt-3 flex gap-4 text-xs text-ink-60"><span className="flex items-center gap-1.5"><i className="size-2.5 rounded bg-snow-green" />Recuperable</span><span className="flex items-center gap-1.5"><i className="size-2.5 rounded bg-snow-red" />No recuperable</span></div>
        </section>
        <section className="rounded-card bg-wash p-3">
          <h2 className="px-2 pt-2 font-semibold">Detalle</h2>
          <table className="mt-1 w-full"><thead><tr><th className={th}>Concepto</th><th className={th}>Tratamiento</th><th className={th + " text-right"}>Monto</th></tr></thead>
            <tbody>{porTipo.map((t) => <tr key={t.k} className="border-t border-line"><td className={td}>{TIPO_LABEL[t.tipo] ?? t.tipo}</td><td className={td + " text-xs text-ink-60"}>{t.rec ? "Recuperable" : "Costo"}</td><td className={td + " text-right tabular-nums"}>{formatARS(t.monto)}</td></tr>)}</tbody></table>
          {porTipo.length === 0 && <p className="p-6 text-center text-ink-40">Sin impuestos en este período.</p>}
        </section>
      </div>
    </>
  );
}
