"use client";
import { Undo2 } from "lucide-react";
import { useState, useTransition } from "react";
import { volverPedidos } from "@/app/(app)/pedidos/actions";
import { btnGhost, btnPrimary } from "@/components/ui/page";
import { Justificacion, justificado } from "./justificacion";

/** Vuelve uno o varios pedidos un paso atrás, con una sola justificación. */
export function Volver({ pedidos, onCancel, onDone }: { pedidos: { id: string; numero: number; estado: string }[]; onCancel: () => void; onDone: () => void }) {
  const [motivo, setMotivo] = useState("");
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const confirmar = (e: React.FormEvent) => {
    e.preventDefault(); setError(null);
    start(async () => { const r = await volverPedidos(pedidos.map((p) => p.id), motivo); if (!r.ok) setError(r.error); else onDone(); });
  };
  return (
    <form onSubmit={confirmar} className="flex flex-col">
      <div className="space-y-3 px-6 pb-5">
        <ul className="space-y-1 text-sm">
          {pedidos.map((p) => <li key={p.id}><b className="tabular-nums">#{String(p.numero).padStart(5, "0")}</b>: {p.estado === "recibido" ? "de Recibido a En camino. Se borran la llegada y las cantidades recibidas." : "de En camino a En proceso. Se borra la fecha de despacho."}</li>)}
        </ul>
        <Justificacion titulo="Vas a ir para atrás" value={motivo} onChange={setMotivo} />
        {error && <p role="alert" className="text-xs text-[#c0392b]">{error}</p>}
      </div>
      <div className="flex justify-end gap-2 border-t border-line px-6 py-4">
        <button type="button" onClick={onCancel} className={btnGhost}>Cancelar</button>
        <button type="submit" disabled={pending || !justificado(motivo)} className={btnPrimary + " bg-[#c0392b] disabled:cursor-not-allowed disabled:opacity-50"}><Undo2 className="size-4" /> {pending ? "Volviendo…" : "Volver atrás"}</button>
      </div>
    </form>
  );
}
