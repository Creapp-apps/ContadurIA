"use client";
import { Truck } from "lucide-react";
import { useEffect, useState } from "react";
import { despachoDe } from "@/app/(app)/pedidos/despacho-actions";
import { ComprobanteDeDespacho } from "./comprobante-despacho";
import type { ComprobanteDespacho, DatosDespacho } from "@/lib/despacho";
import { Checkbox } from "@/components/ui/checkbox";
import { InputPesos, numeroAPesos, pesosANumero } from "@/components/ui/input-pesos";
import { btnGhost, btnPrimary } from "@/components/ui/page";
import { DatePicker } from "@/components/ui/date-picker";
import { DESPACHO_ANTES, despachoInvalido, desdeElPedido, hoyAR } from "@/lib/fechas";

/** Antes de pasar a «En camino» hay que decir cuánto sale el envío (o dejar asentado que no tiene). */
export function Despacho({ pedidoId, envio, pedido, onCancel, onConfirm }: { pedidoId: string; envio: number; pedido: string; onCancel: () => void; onConfirm: (envio: number, fecha: string) => void }) {
  const [fecha, setFecha] = useState(hoyAR);
  const [valor, setValor] = useState(numeroAPesos(envio));
  const [sinEnvio, setSinEnvio] = useState(false);
  const monto = sinEnvio ? 0 : pesosANumero(valor);
  // Con comprobante, la fecha (y el costo, si lo trae) salen del papel y no se editan a mano.
  const [papel, setPapel] = useState<ComprobanteDespacho | null>(null);
  const antes = despachoInvalido(fecha, pedido);
  const aplicar = (d: DatosDespacho | null) => {
    if (d?.fecha) setFecha(d.fecha);
    if (d?.costo != null) { setValor(numeroAPesos(d.costo)); setSinEnvio(d.costo === 0); }
    setPapel(d ? { ...d, leido: null } : null);
  };
  useEffect(() => {
    let vivo = true;
    void despachoDe(pedidoId).then((r) => { if (!vivo || !r?.comprobante?.fecha) return; setFecha(r.comprobante.fecha); setPapel(r.comprobante); }).catch(() => {});
    return () => { vivo = false; };
  }, [pedidoId]);
  const falta = (!sinEnvio && !(monto > 0)) || !fecha || fecha > hoyAR() || antes;
  return (
    <form className="flex flex-col" onSubmit={(e) => { e.preventDefault(); if (!falta) onConfirm(monto, fecha); }}>
      <div className="max-h-[70vh] space-y-3 overflow-y-auto px-6 pb-5">
        <p className="text-sm text-ink-60">Confirmá que el proveedor ya despachó. El envío se divide en partes iguales por unidad para calcular el costo real, y la deuda queda generada.</p>
        <ComprobanteDeDespacho pedidoId={pedidoId} fechaPedido={pedido} actual={papel} envio={monto || 0} costoEditable puedeEscribir onGuardado={aplicar} />
        <div className="space-y-1 text-sm font-medium">¿Qué día lo despachó? *
          <DatePicker value={fecha} onChange={setFecha} min={desdeElPedido(pedido)} max={hoyAR()} avisoMin="El despacho no puede ser anterior a la fecha del pedido" minEstricto disabled={!!papel} className="h-10 font-normal" />
        </div>
        {antes && <p role="alert" className="text-xs text-[#c0392b]">{DESPACHO_ANTES}</p>}
        <label className="block space-y-1 text-sm font-medium">Valor del envío *
          <InputPesos autoFocus disabled={sinEnvio || papel?.costo != null} value={sinEnvio ? "0" : valor} onChange={setValor} className="h-10 text-base disabled:opacity-50" />
        </label>
        <Checkbox className="items-center gap-2 text-sm" disabled={papel?.costo != null} checked={sinEnvio} onChange={setSinEnvio} label="Este pedido no tiene costo de envío" />
      </div>
      <div className="flex justify-end gap-2 border-t border-line px-6 py-4">
        <button type="button" onClick={onCancel} className={btnGhost}>Cancelar</button>
        <button type="submit" disabled={falta} className={btnPrimary + " disabled:cursor-not-allowed disabled:opacity-50"}><Truck className="size-4" /> Pasar a «En camino»</button>
      </div>
    </form>
  );
}
