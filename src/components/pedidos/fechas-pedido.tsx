"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { fijarFechas } from "@/app/(app)/pedidos/actions";
import { DatePicker } from "@/components/ui/date-picker";
import { ComprobanteDeDespacho } from "./comprobante-despacho";
import type { ComprobanteDespacho } from "@/lib/despacho";
import { btnPrimary } from "@/components/ui/page";
import { Justificacion, justificado } from "./justificacion";
import { DESPACHO_ANTES, despachoInvalido, desdeElPedido, diasEntre, enDias, hoyAR } from "@/lib/fechas";
import { fechaCorta } from "@/lib/format";

type Props = { envio: number; comprobante: ComprobanteDespacho | null; id: string; pedido: string; despacho: string | null; llegada: string | null; control: string | null; recibido: boolean; puedeEscribir: boolean };

/** Las fechas reales del recorrido. Se corrigen acá si se cargaron mal. */
export function FechasPedido({ envio, comprobante, id, pedido, despacho, llegada, control, recibido, puedeEscribir }: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [d, setD] = useState(despacho ?? "");
  const [l, setL] = useState(llegada ?? "");
  const [error, setError] = useState<string | null>(null);
  const cambio = d !== (despacho ?? "") || l !== (llegada ?? "");
  const [motivo, setMotivo] = useState("");
  const pisa = (!!despacho && d !== despacho) || (!!llegada && !!l && l !== llegada);
  const rara = cambio && ([d, l].some((f) => f && f < pedido) || (!!d && !!l && l < d));
  const explicar = pisa || rara;
  const antes = despachoInvalido(d || null, pedido, despacho);
  const guardar = (e: React.FormEvent) => {
    e.preventDefault(); setError(null);
    start(async () => {
      const r = await fijarFechas(id, d || null, recibido ? l || null : null, explicar ? motivo : "");
      if (!r.ok) setError(r.error); else router.refresh();
    });
  };
  const fija = (titulo: string, valor: string | null) => <div><p className="text-xs text-ink-60">{titulo}</p><p className="flex h-9 items-center font-medium">{valor ? fechaCorta(valor) : "Pendiente"}</p></div>;
  return (
    <form onSubmit={guardar} aria-label="Fechas del pedido" className="w-full flex-none rounded-card border border-line bg-white p-4">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        {fija("Pedido", pedido)}
        <div className="w-44 text-xs text-ink-60">Despacho del proveedor
          <DatePicker aria-label="Despacho del proveedor" value={d} onChange={setD} min={desdeElPedido(pedido)} max={hoyAR()} avisoMin="El despacho no puede ser anterior a la fecha del pedido" minEstricto disabled={!puedeEscribir || !!comprobante} className="mt-0.5 h-9 text-sm text-ink" />
        </div>
        {recibido ? <div className="w-44 text-xs text-ink-60">Llegada al depósito
          <DatePicker aria-label="Llegada al depósito" value={l} onChange={setL} min={d && d > desdeElPedido(pedido) ? d : desdeElPedido(pedido)} max={hoyAR()} avisoMin="La llegada es anterior al pedido o al despacho" disabled={!puedeEscribir} className="mt-0.5 h-9 text-sm text-ink" />
        </div> : fija("Llegada al depósito", null)}
        {fija("Control de calidad", control)}
        {cambio && <button type="submit" disabled={pending || antes || (explicar && !justificado(motivo))} className={btnPrimary + " h-9"}>{pending ? "Guardando…" : "Guardar fechas"}</button>}
      </div>
      <div className="mt-3"><ComprobanteDeDespacho pedidoId={id} fechaPedido={pedido} actual={comprobante} envio={envio} costoEditable={!recibido} puedeEscribir={puedeEscribir} onGuardado={() => router.refresh()} /></div>
      {explicar && <div className="mt-3"><Justificacion titulo={pisa ? "Vas a cambiar una fecha ya guardada" : "Hay una fecha fuera de orden"} value={motivo} onChange={setMotivo} /></div>}
      {[despacho, llegada].some((f) => f && f < pedido) && <p role="alert" className="mt-2 rounded-lg bg-snow-red px-3 py-2 text-xs font-semibold text-[#c0392b]">⚠ Hay una fecha anterior al pedido.</p>}
      {llegada && llegada >= pedido && <p className="mt-2 text-xs text-ink-60">Desde el pedido hasta la llegada: <b>{llegada === pedido ? "el mismo día" : enDias(diasEntre(pedido, llegada))}</b>{despacho && <> (preparación {enDias(diasEntre(pedido, despacho))}, envío {enDias(diasEntre(despacho, llegada))})</>}.</p>}
      {antes && <p role="alert" className="mt-2 text-xs text-[#c0392b]">{DESPACHO_ANTES}</p>}
      {error && <p role="alert" className="mt-2 text-xs text-[#c0392b]">{error}</p>}
    </form>
  );
}
