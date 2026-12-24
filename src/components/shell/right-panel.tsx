"use client";
import { motion } from "motion/react";
import { auditoria, impuestos, vencimientos } from "@/lib/mock-data";

const tono = { red: "bg-snow-red", yellow: "bg-snow-yellow", blue: "bg-snow-blue", green: "bg-snow-green" } as const;

function Item({ icon, tone, title, sub, vivo, i }: { icon: string; tone: string; title: string; sub: string; vivo?: boolean; i: number }) {
  return (
    <motion.div
      initial={{ opacity: 0.4, x: 16 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: 0.1 * i, duration: 0.5 }}
      className="flex gap-2 rounded-lg p-2 transition-colors hover:bg-wash"
    >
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

function Bloque({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="px-2 pb-2 text-sm font-semibold">{titulo}</h2>
      {children}
    </section>
  );
}

export function RightPanel() {
  return (
    <aside className="flex w-[288px] shrink-0 flex-col gap-6 overflow-hidden border-l border-line p-5">
      <Bloque titulo="Vencimientos">
        {vencimientos.map((v, i) => <Item key={v.dia} i={i} icon={v.dia} tone={tono[v.tone]} title={v.texto} sub={v.cuando} />)}
      </Bloque>
      <Bloque titulo="Auditoría">
        {auditoria.map((a, i) => <Item key={i} i={i} icon={a.quien} tone="bg-snow-violet" title={a.texto} sub={a.cuando} vivo={a.vivo} />)}
      </Bloque>
      <Bloque titulo="Impuestos">
        {impuestos.map((x, i) => <Item key={i} i={i} icon={x.sigla} tone={tono[x.tone]} title={x.texto} sub={x.detalle} />)}
      </Bloque>
    </aside>
  );
}
