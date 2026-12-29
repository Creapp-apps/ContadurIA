"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { fijarFechas } from "@/app/(app)/pedidos/actions";
import { inputCls } from "@/components/ui/fields";
import { btnPrimary } from "@/components/ui/page";
import { diasEntre, enDias, hoyAR } from "@/lib/fechas";
import { fechaCorta } from "@/lib/format";

type Props = { id: string; pedido: string; despacho: string | null; llegada: string | null; control: string | null; recibido: boolean; puedeEscribir: boolean };

/** Las fechas reales del recorrido. Se corrigen acá si se cargaron mal. */
export function FechasPedido({ id, pedido, despacho, llegada, control, recibido, puedeEscribir }: Props) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [d, setD] = useState(despacho ?? "");
  const [l, setL] = useState(llegada ?? "");
  const [error, setError] = useState<string | null>(null);
  const cambio = d !== (despacho ?? "") || l !== (llegada ?? "");
  const guardar = (e: React.FormEvent) => {
    e.preventDefault(); setError(null);
    start(async () => {
      const r = await fijarFechas(id, d || null, recibido ? l || null : null);
      if (!r.ok) setError(r.error); else router.refresh();
    });
  };
  const fija = (titulo: string, valor: string | null) => <div><p className="text-xs text-ink-60">{titulo}</p><p className="flex h-9 items-center font-medium">{valor ? fechaCorta(valor) : "Pendiente"}</p></div>;
  return (
    <form onSubmit={guardar} aria-label="Fechas del pedido" className="w-full flex-none rounded-card border border-line bg-white p-4">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
        {fija("Pedido", pedido)}
        <label className="text-xs text-ink-60">Despacho del proveedor<input type="date" value={d} max={hoyAR()} disabled={!puedeEscribir} onChange={(e) => setD(e.target.value)} className={inputCls + " mt-0.5 h-9 w-40 text-sm"} /></label>
        {recibido ? <label className="text-xs text-ink-60">Llegada al depósito<input type="date" value={l} min={d || undefined} max={hoyAR()} disabled={!puedeEscribir} onChange={(e) => setL(e.target.value)} className={inputCls + " mt-0.5 h-9 w-40 text-sm"} /></label> : fija("Llegada al depósito", null)}
        {fija("Control de calidad", control)}
        {cambio && <button type="submit" disabled={pending} className={btnPrimary + " h-9"}>{pending ? "Guardando…" : "Guardar fechas"}</button>}
      </div>
      {llegada && <p className="mt-2 text-xs text-ink-60">Desde el pedido hasta la llegada: <b>{enDias(diasEntre(pedido, llegada))}</b>{despacho && <> (preparación {enDias(diasEntre(pedido, despacho))}, envío {enDias(diasEntre(despacho, llegada))})</>}.</p>}
      {error && <p role="alert" className="mt-2 text-xs text-[#c0392b]">{error}</p>}
    </form>
  );
}
