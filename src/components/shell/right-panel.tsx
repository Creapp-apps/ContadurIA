"use client";
import { motion } from "motion/react";
import Link from "next/link";
import { fechaCorta, formatARS } from "@/lib/format";

const tono = { red: "bg-snow-red", yellow: "bg-snow-yellow", blue: "bg-snow-blue", green: "bg-snow-green" } as const;
export type PanelDatos = {
  vencimientos: { proveedor: string; monto: number; fecha: string; dias: number }[];
  auditoria: { quien: string; texto: string; cuando: string }[];
  iva: number; percepciones: number;
};

function Item({ icon, tone, title, sub, vivo, i }: { icon: string; tone: string; title: string; sub: string; vivo?: boolean; i: number }) {
  return (
    <motion.div initial={{ opacity: 0.4, x: 16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 * i, duration: 0.5 }} className="flex gap-2 rounded-lg p-2 transition-colors hover:bg-wash">
      <span className={`grid size-6 flex-none place-items-center rounded-lg text-[11px] font-semibold ${tone}`}>{icon}</span>
      <div className="min-w-0">
        <div className="truncate">
          {vivo && <span className="mr-1.5 inline-block size-1.5 rounded-full bg-[#4caf50] [animation:pulse-dot_1.6s_infinite]" />}
          {title}
        </div>
        <div className="text-xs text-ink-40">{sub}</div>
      </div>
    </motion.div>
  );
}

function Bloque({ titulo, href, children }: { titulo: string; href: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="px-2 pb-2 text-sm font-semibold"><Link href={href} className="hover:underline">{titulo}</Link></h2>
      {children}
    </section>
  );
}

const cuando = (d: number) => (d < 0 ? `Vencido hace ${-d} d` : d === 0 ? "Hoy" : d === 1 ? "Mañana" : `En ${d} días`);

export function RightPanel({ datos }: { datos: PanelDatos }) {
  const total = datos.iva + datos.percepciones;
  return (
    <aside className="flex w-[288px] shrink-0 flex-col gap-6 overflow-hidden border-l border-line p-5">
      <Bloque titulo="Vencimientos" href="/pagos">
        {datos.vencimientos.length === 0 && <p className="px-2 text-ink-40">Sin pagos pendientes.</p>}
        {datos.vencimientos.map((v, i) => <Item key={i} i={i} icon={v.fecha.slice(8, 10)} tone={v.dias < 0 ? tono.red : v.dias <= 3 ? tono.red : v.dias <= 10 ? tono.yellow : tono.blue}
          title={`${v.proveedor} · ${formatARS(v.monto)}`} sub={`${cuando(v.dias)} · ${fechaCorta(v.fecha)}`} />)}
      </Bloque>
      <Bloque titulo="Auditoría" href="/auditoria">
        {datos.auditoria.length === 0 && <p className="px-2 text-ink-40">Sin movimientos.</p>}
        {datos.auditoria.map((a, i) => <Item key={i} i={i} icon={a.quien} tone="bg-snow-violet" title={a.texto} sub={a.cuando} vivo={i === 0} />)}
      </Bloque>
      <Bloque titulo="Impuestos del mes" href="/impuestos">
        <Item i={0} icon="%" tone={tono.green} title={`IVA crédito fiscal · ${formatARS(datos.iva)}`} sub={total ? `${Math.round((datos.iva / total) * 100)}% del total` : "Sin datos"} />
        <Item i={1} icon="%" tone={tono.blue} title={`Percepciones · ${formatARS(datos.percepciones)}`} sub={total ? `${Math.round((datos.percepciones / total) * 100)}% del total` : "Sin datos"} />
      </Bloque>
    </aside>
  );
}
