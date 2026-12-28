"use client";
import { TriangleAlert } from "lucide-react";
import { useState, useTransition } from "react";
import { corregirProveedor } from "@/app/(app)/pedidos/actions";
import { btnGhost, btnPrimary } from "@/components/ui/page";
import { Select } from "@/components/ui/select";

export function CorregirProveedor({ pedidoId, actual, pagado, proveedores, onCancel, onDone }: {
  pedidoId: string; actual: string; pagado: boolean; proveedores: { id: string; nombre: string }[]; onCancel: () => void; onDone: () => void;
}) {
  const [pending, start] = useTransition();
  const [nuevo, setNuevo] = useState("");
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const guardar = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      setError(null);
      const r = await corregirProveedor(pedidoId, nuevo, motivo).catch(() => ({ ok: false as const, error: "Falló la conexión. Probá de nuevo." }));
      if (r.ok) onDone(); else setError(r.error);
    });
  };
  return (
    <form onSubmit={guardar} className="space-y-4 px-6 pb-6">
      <p className="text-sm text-ink-60">Cambia el proveedor de la orden y de sus pagos. Las cantidades, los precios y el stock quedan como están.</p>
      {pagado && (
        <p role="alert" className="flex gap-2 rounded-xl bg-snow-yellow p-3 text-sm"><TriangleAlert className="mt-0.5 size-4 flex-none" />
          Este pedido ya tiene pagos hechos. Van a figurar a nombre del proveedor nuevo: verificá a quién le enviaste la plata.</p>
      )}
      <div>
        <span className="mb-1 block text-xs text-ink-60">Proveedor correcto</span>
        <Select aria-label="Proveedor correcto" value={nuevo} onChange={setNuevo} placeholder="Elegí un proveedor" options={proveedores.filter((p) => p.id !== actual).map((p) => [p.id, p.nombre] as const)} />
      </div>
      <label className="block">
        <span className="mb-1 block text-xs text-ink-60">Motivo de la corrección</span>
        <textarea value={motivo} maxLength={300} rows={3} onChange={(e) => setMotivo(e.target.value)} className="w-full rounded-lg border border-line bg-white p-3 text-sm outline-none focus:ring-2 focus:ring-ink/10" />
      </label>
      {error && <p role="alert" className="text-sm text-[#c0392b]">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className={btnGhost} disabled={pending} onClick={onCancel}>Cancelar</button>
        <button className={btnPrimary + " disabled:opacity-50"} disabled={pending || !nuevo || !motivo.trim()}>{pending ? "Guardando…" : "Corregir proveedor"}</button>
      </div>
    </form>
  );
}
