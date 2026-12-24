"use client";
import { AnimatePresence, motion } from "motion/react";
import { Check, ChevronDown, X } from "lucide-react";
import { useState, useTransition } from "react";
import { autorizarMcp } from "@/app/mcp/autorizar/actions";
import { Conector, MarcaAgente } from "@/components/mcp/conector";
import { DURACION_FUSION_MS, FusionExito } from "@/components/mcp/fusion-exito";
import { cn } from "@/lib/utils";

type Item = { id: string; titulo: string; texto: string };
export type ConsentProps = { params: Record<string, string>; cliente: string; destino: string; empresa: string; persona: string; rol: string; version: string; items: readonly Item[] };

const PUEDE = ["Consultar proveedores, pedidos, stock, costos, impuestos y pagos", "Ver solo lo que tu rol ya puede ver, de tu empresa"];
const NO_PUEDE = ["Crear, cambiar ni borrar nada", "Ver datos de otras empresas", "Seguir conectado para siempre: vence y se puede revocar"];

// Pantalla de autorización (OAuth) de un agente que se conecta solo. Es una puerta: sin menú y con un solo camino.
export function ConsentScreen(p: ConsentProps) {
  const [abierto, setAbierto] = useState(false);
  const [leyo, setLeyo] = useState(false);
  const [acepto, setAcepto] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enviado, setEnviado] = useState(false);
  const [cine, setCine] = useState(false);
  const [pending, start] = useTransition();
  const ocupado = pending || enviado;

  const ir = (rechazar: boolean) => start(async () => {
    const r = await autorizarMcp({ params: p.params, version: p.version, acepto, rechazar });
    if (!r.ok) return setError(r.error);
    setEnviado(true);
    setCine(!rechazar);
    setTimeout(() => window.location.assign(r.redirectTo), rechazar ? 300 : DURACION_FUSION_MS);
  });

  return (
    <main className="relative grid min-h-dvh place-items-center overflow-hidden bg-wash px-4 py-8">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(55%_45%_at_50%_0%,rgba(251,146,60,.22),transparent_70%),radial-gradient(40%_35%_at_90%_100%,rgba(194,65,12,.10),transparent_70%)]" />
      <motion.div initial={{ opacity: 0, y: 36, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: "spring", stiffness: 220, damping: 26 }}
        className="relative w-full max-w-[580px] rounded-[28px] border border-black/[.05] bg-white p-6 shadow-[0_30px_80px_-30px_rgba(28,25,23,.35)] sm:p-9">
        <Conector izquierda={<MarcaAgente nombre={p.cliente} />} />
        <div className="mt-7 space-y-2 text-center">
          <h1 className="text-[26px] font-semibold leading-8">{p.cliente} quiere conectarse a {p.empresa}</h1>
          <p className="text-ink-60">Vas a autorizarlo como <b className="text-ink">{p.persona}</b> · {p.rol}</p>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {[["Podrá", PUEDE, "text-[#2e9e6a]", Check], ["No podrá", NO_PUEDE, "text-[#c0392b]", X]].map(([t, lista, color, Icono], i) => {
            const I = Icono as typeof Check;
            return (
              <motion.div key={t as string} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 + i * 0.1 }} className="rounded-2xl bg-wash p-4">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-40">{t as string}</p>
                <ul className="space-y-1.5 text-sm">
                  {(lista as string[]).map((x) => <li key={x} className="flex gap-2"><I className={cn("mt-0.5 size-4 flex-none", color as string)} strokeWidth={2.5} />{x}</li>)}
                </ul>
              </motion.div>
            );
          })}
        </div>
        <p className="mt-4 text-center text-xs text-ink-40">Al autorizar vuelve a <b className="text-ink">{p.destino}</b>. Si no reconocés ese sitio, cancelá.</p>

        <section className="mt-5 rounded-2xl border border-line p-4">
          <button type="button" onClick={() => { setAbierto((a) => !a); setLeyo(true); }} aria-expanded={abierto} className="flex w-full items-center justify-between text-left font-medium">
            Consideraciones a tener en cuenta
            <ChevronDown className={cn("size-4 transition-transform duration-300", abierto && "rotate-180")} />
          </button>
          <AnimatePresence initial={false}>
            {abierto ? (
              <motion.ol initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                className="mt-3 max-h-60 list-decimal space-y-3 overflow-auto pl-5 pr-1 text-sm">
                {p.items.map((i) => <li key={i.id}><b>{i.titulo}.</b> <span className="text-ink-60">{i.texto}</span></li>)}
              </motion.ol>
            ) : !leyo && <p className="mt-1.5 text-sm text-ink-40">Abrilas y leelas para poder aceptar.</p>}
          </AnimatePresence>
        </section>

        <label className={cn("mt-4 flex items-start gap-2.5 text-sm transition-opacity", !leyo && "opacity-45")}>
          <input type="checkbox" disabled={!leyo || ocupado} checked={acepto} onChange={(e) => setAcepto(e.target.checked)} className="mt-0.5 size-4 accent-[#c2410c]" />
          Leí las consideraciones y acepto que los datos que consulte el agente salen de ContadurIA hacia su proveedor.
        </label>
        {error && <p role="alert" className="mt-3 text-sm text-[#c0392b]">{error}</p>}

        <div className="mt-6 flex flex-col gap-2">
          <motion.button whileTap={{ scale: 0.98 }} disabled={!leyo || !acepto || ocupado} onClick={() => ir(false)}
            className="h-12 rounded-xl bg-ink text-base font-medium text-white transition-opacity disabled:opacity-40">{pending ? "Autorizando…" : "Autorizar conexión"}</motion.button>
          <button disabled={ocupado} onClick={() => ir(true)} className="h-10 rounded-xl text-ink-60 transition-colors hover:text-ink disabled:opacity-40">Cancelar</button>
        </div>
      </motion.div>

      {cine && <FusionExito cliente={p.cliente} empresa={p.empresa} />}
    </main>
  );
}
