"use client";
import { Truck } from "lucide-react";
import { useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { InputPesos, numeroAPesos, pesosANumero } from "@/components/ui/input-pesos";
import { btnGhost, btnPrimary } from "@/components/ui/page";
import { DatePicker } from "@/components/ui/date-picker";
import { desdeElPedido, hoyAR } from "@/lib/fechas";

/** Antes de pasar a «En camino» hay que decir cuánto sale el envío (o dejar asentado que no tiene). */
export function Despacho({ envio, pedido, onCancel, onConfirm }: { envio: number; pedido: string; onCancel: () => void; onConfirm: (envio: number, fecha: string) => void }) {
  const [fecha, setFecha] = useState(hoyAR);
  const [valor, setValor] = useState(numeroAPesos(envio));
  const [sinEnvio, setSinEnvio] = useState(false);
  const monto = sinEnvio ? 0 : pesosANumero(valor);
  const falta = (!sinEnvio && !(monto > 0)) || !fecha || fecha > hoyAR() || fecha < desdeElPedido(pedido);
  return (
    <form className="flex flex-col" onSubmit={(e) => { e.preventDefault(); if (!falta) onConfirm(monto, fecha); }}>
      <div className="space-y-3 px-6 pb-5">
        <p className="text-sm text-ink-60">Confirmá que el proveedor ya despachó. El envío se divide en partes iguales por unidad para calcular el costo real, y la deuda queda generada.</p>
        <div className="space-y-1 text-sm font-medium">¿Qué día lo despachó? *
          <DatePicker value={fecha} onChange={setFecha} min={desdeElPedido(pedido)} max={hoyAR()} avisoMin="El despacho no puede ser anterior a la fecha del pedido" className="h-10 font-normal" />
        </div>
        <label className="block space-y-1 text-sm font-medium">Valor del envío *
          <InputPesos autoFocus disabled={sinEnvio} value={sinEnvio ? "0" : valor} onChange={setValor} className="h-10 text-base disabled:opacity-50" />
        </label>
        <Checkbox className="items-center gap-2 text-sm" checked={sinEnvio} onChange={setSinEnvio} label="Este pedido no tiene costo de envío" />
      </div>
      <div className="flex justify-end gap-2 border-t border-line px-6 py-4">
        <button type="button" onClick={onCancel} className={btnGhost}>Cancelar</button>
        <button type="submit" disabled={falta} className={btnPrimary + " disabled:cursor-not-allowed disabled:opacity-50"}><Truck className="size-4" /> Pasar a «En camino»</button>
      </div>
    </form>
  );
}
