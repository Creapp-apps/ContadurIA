"use client";
import { AnimatePresence, motion } from "motion/react";
import { Check, Plus, Wallet, X, Receipt } from "lucide-react";
import { abrirComprobantes } from "@/lib/visor-store";
import { useMemo, useState, useTransition } from "react";
import { anularPago, crearPago, registrarPago } from "@/app/(app)/pagos/actions";
import { CampoCotizacion, useCotizacion } from "@/components/ui/campo-cotizacion";
import { formatUsd, useCotizacionDe } from "@/lib/use-dolar";
import type { ReglaDolar } from "@/lib/regla-dolar";
import { Drawer } from "@/components/ui/drawer";
import { Field, SelectField } from "@/components/ui/fields";
import { Badge, Empty, PageHeader, Segmented, Stat, btnGhost, btnPrimary, td, th, type Tono } from "@/components/ui/page";
import { avisar, confirmar } from "@/lib/confirmar";
import { fechaCorta, formatARS } from "@/lib/format";
import { parseNum } from "@/lib/num";

export type FilaPago = { id: string; proveedor: string; comprobante: string | null; monto: number; vencimiento: string; estado: string; medio: string | null; fecha_pago: string | null; dias: number; usd: { saldo: number; restoArs: number } | null; dolar: ReglaDolar; deOrden: boolean };
const MEDIOS = [["transferencia", "Transferencia"], ["cheque", "Cheque"], ["echeq", "eCheq"], ["efectivo", "Efectivo"], ["tarjeta", "Tarjeta"], ["otro", "Otro"]] as const;
const medioLabel: Record<string, string> = { ...Object.fromEntries(MEDIOS), nota_credito: "Nota de crédito", saldo_favor: "Saldo a favor" }; // no se elige a mano: la pone la nota al cargarse

function estadoDe(f: FilaPago): [string, Tono] {
  if (f.estado === "pagado") return ["Pagado", "green"];
  if (f.estado === "anulado") return ["Anulado", "gray"];
  if (f.dias < 0) return [`Vencido hace ${-f.dias} d`, "red"];
  if (f.dias === 0) return ["Vence hoy", "yellow"];
  if (f.dias <= 7) return [`Vence en ${f.dias} d`, "yellow"];
  return [`En ${f.dias} d`, "blue"];
}

export function PagosView({ filas, proveedores, puedeEscribir }: { filas: FilaPago[]; proveedores: { id: string; nombre: string }[]; puedeEscribir: boolean }) {
  // Lo que está en dólares se muestra al dólar de hoy de cada proveedor; sin cotización, el estimado guardado.
  const hoy = useCotizacionDe();
  const enPesos = (f: FilaPago, dolar: number | null | undefined) => (f.usd && dolar ? Math.round((f.usd.restoArs + f.usd.saldo * dolar) * 100) / 100 : f.monto);
  const [filtro, setFiltro] = useState("pendientes");
  const [pagar, setPagar] = useState<FilaPago | null>(null);
  const cot = useCotizacion(pagar?.dolar);
  const [nuevo, setNuevo] = useState(false);
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);

  const pend = filas.filter((f) => f.estado === "pendiente");
  const vencidos = pend.filter((f) => f.dias < 0);
  const semana = pend.filter((f) => f.dias >= 0 && f.dias <= 7);
  const suma = (xs: FilaPago[]) => xs.reduce((s, f) => s + enPesos(f, hoy(f.dolar)), 0);
  const visibles = useMemo(() => filas.filter((f) =>
    filtro === "pendientes" ? f.estado === "pendiente" : filtro === "vencidos" ? f.estado === "pendiente" && f.dias < 0 :
    filtro === "cheques" ? ["cheque", "echeq"].includes(f.medio ?? "") : filtro === "pagados" ? f.estado === "pagado" : true), [filas, filtro]);

  return (
    <>
      <PageHeader title="Pagos y cheques" subtitle="Vencimientos y cuenta corriente con proveedores"
        action={puedeEscribir && <button onClick={() => setNuevo(true)} className={btnPrimary}><Plus className="size-4" /> Nuevo pago</button>} />
      <div className="grid grid-cols-4 gap-4">
        <Stat i={0} tone="blue" label="Deuda total" value={formatARS(suma(pend))} hint={`${pend.length} ${pend.length === 1 ? "pago pendiente" : "pagos pendientes"}`} />
        <Stat i={1} tone={vencidos.length ? "red" : "green"} label="Vencido" value={formatARS(suma(vencidos))} hint={vencidos.length ? `${vencidos.length} ${vencidos.length === 1 ? "atrasado" : "atrasados"}` : "Sin atrasos"} />
        <Stat i={2} tone="yellow" label="Vence en 7 días" value={formatARS(suma(semana))} hint={`${semana.length} ${semana.length === 1 ? "pago" : "pagos"}`} />
        <Stat i={3} tone="green" label="Pagado" value={formatARS(suma(filas.filter((f) => f.estado === "pagado")))} />
      </div>
      <Segmented id="filtro-pagos" value={filtro} onChange={setFiltro}
        options={[["pendientes", "Pendientes"], ["vencidos", `Vencidos (${vencidos.length})`], ["cheques", "Cheques"], ["pagados", "Pagados"], ["todos", "Todos"]]} />
      {filas.length === 0 ? (
        <Empty icon={Wallet} title="Sin pagos todavía" text="Los pagos se generan solos al confirmar un pedido, o los cargás a mano." />
      ) : (
        <div className="overflow-x-auto rounded-card bg-wash p-2">
          <table className="w-full min-w-[780px]">
            <thead><tr><th className={th}>Vencimiento</th><th className={th}>Proveedor</th><th className={th}>Comprobante</th><th className={th}>Medio</th><th className={th}>Estado</th><th className={th + " text-right"}>Monto</th><th className={th} /></tr></thead>
            <tbody>
              <AnimatePresence initial>
                {visibles.map((f, i) => {
                  const [label, tone] = estadoDe(f);
                  return (
                    <motion.tr key={f.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ delay: Math.min(i, 12) * 0.03 }} className="border-t border-line hover:bg-black/[.03]">
                      <td className={td + " tabular-nums"}>{fechaCorta(f.vencimiento)}</td>
                      <td className={td + " font-medium"}>{f.proveedor}</td>
                      <td className={td + " text-ink-60"}>{f.comprobante ?? "—"}</td>
                      <td className={td}>{f.medio ? medioLabel[f.medio] : "—"}</td>
                      <td className={td}><Badge tone={tone}>{label}</Badge>{f.fecha_pago && <span className="ml-2 text-xs text-ink-40">{fechaCorta(f.fecha_pago)}</span>}</td>
                      <td className={td + " text-right tabular-nums"}>{formatARS(enPesos(f, hoy(f.dolar)))}{f.usd && <span className="block text-xs text-ink-40">{formatUsd(f.usd.saldo)}{f.usd.restoArs > 0 && ` + ${formatARS(f.usd.restoArs)}`}</span>}</td>
                      <td className={td + " text-right"}>
                        {f.estado === "pagado" && <button type="button" aria-label="Ver orden de pago y recibo" title="Orden de pago y recibo" onClick={() => abrirComprobantes({ pagoId: f.id, tipo: "pago" })} className="inline-grid size-8 place-items-center rounded-lg text-ink-60 hover:bg-black/5"><Receipt className="size-4" /></button>}
                        {puedeEscribir && f.estado === "pendiente" && (
                          <span className="inline-flex gap-1">
                            <button aria-label="Registrar pago" title="Registrar pago" onClick={() => { setErr(null); cot.setTexto(null); setPagar(f); }} className="grid size-8 place-items-center rounded-lg text-ink-60 hover:bg-black/5"><Check className="size-4" /></button>
                            <button aria-label="Anular pago" title="Anular" disabled={pending} onClick={async () => { if (f.deOrden) { await avisar("Este saldo no se anula desde acá", "Es el saldo de un pedido: la deuda sale de la compra. Para sacarla, anulá o corregí el pedido."); return; } if (await confirmar({ titulo: "¿Anular este pago?", mensaje: "Queda registrado como anulado y deja de contar en la deuda.", confirmar: "Anular pago", peligro: true })) start(async () => { const r = await anularPago(f.id); if (!r.ok) await avisar("No se pudo anular el pago", r.error); }); }} className="grid size-8 place-items-center rounded-lg text-ink-60 hover:bg-black/5"><X className="size-4" /></button>
                          </span>
                        )}
                      </td>
                    </motion.tr>
                  );
                })}
              </AnimatePresence>
            </tbody>
          </table>
          {visibles.length === 0 && <p className="p-8 text-center text-ink-40">No hay pagos en esta vista.</p>}
        </div>
      )}

      <Drawer open={!!pagar} onClose={() => setPagar(null)} title="Registrar pago" subtitle={pagar?.proveedor} width={440}>
        {pagar && (
          <form className="flex flex-1 flex-col" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); if (pagar.usd && !cot.valor) { setErr("Cargá la cotización del dólar."); return; } start(async () => { const r = await registrarPago(pagar.id, String(f.get("fecha") ?? ""), String(f.get("medio") ?? ""), pagar.usd ? cot.valor! : undefined); if (!r.ok) setErr(r.error); else { setPagar(null); abrirComprobantes({ pagoId: pagar.id, tipo: "pago" }); } }); }}>
            <div className="flex-1 space-y-3 px-6">
              <p className="text-ink-60">Monto: <b className="text-ink">{formatARS(enPesos(pagar, cot.valor))}</b>{pagar.usd && ` (${formatUsd(pagar.usd.saldo)})`}</p>
              {pagar.usd && <CampoCotizacion c={cot} />}
              <Field name="fecha" type="date" label="Fecha de pago" hint="Vacío = hoy." />
              <SelectField name="medio" label="Medio de pago" options={MEDIOS} placeholder="Sin definir" />
            </div>
            <div className="flex items-center gap-3 border-t border-line px-6 py-4">
              {err && <p role="alert" className="mr-auto text-xs text-[#c0392b]">{err}</p>}
              <button type="button" onClick={() => setPagar(null)} className={btnGhost + " ml-auto"}>Cancelar</button>
              <button disabled={pending} className={btnPrimary}>{pending ? "Guardando…" : "Marcar como pagado"}</button>
            </div>
          </form>
        )}
      </Drawer>

      <Drawer open={nuevo} onClose={() => setNuevo(false)} title="Nuevo pago" width={480}>
        <form key={String(nuevo)} className="flex flex-1 flex-col" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); const g = (k: string) => String(f.get(k) ?? "");
          start(async () => { const r = await crearPago({ proveedor_id: g("proveedor_id"), comprobante: g("comprobante"), monto: parseNum(g("monto")), fecha_vencimiento: g("fecha_vencimiento"), medio: g("medio"), observaciones: g("observaciones") }); if (!r.ok) setErr(r.error); else setNuevo(false); }); }}>
          <div className="flex-1 space-y-3 px-6">
            <SelectField name="proveedor_id" label="Proveedor *" options={proveedores.map((p) => [p.id, p.nombre] as const)} placeholder="Elegí un proveedor" required />
            <div className="grid grid-cols-2 gap-3">
              <Field name="monto" label="Monto ($) *" mascara="importe" required />
              <Field name="fecha_vencimiento" type="date" label="Vencimiento *" required />
              <Field name="comprobante" label="Comprobante" placeholder="Factura A 0001-00001234" className="col-span-2" />
              <SelectField name="medio" label="Medio previsto" options={MEDIOS} className="col-span-2" />
            </div>
            <Field name="observaciones" label="Observaciones" />
          </div>
          <div className="flex items-center gap-3 border-t border-line px-6 py-4">
            {err && <p role="alert" className="mr-auto text-xs text-[#c0392b]">{err}</p>}
            <button type="button" onClick={() => setNuevo(false)} className={btnGhost + " ml-auto"}>Cancelar</button>
            <button disabled={pending} className={btnPrimary}>{pending ? "Guardando…" : "Crear pago"}</button>
          </div>
        </form>
      </Drawer>
    </>
  );
}
