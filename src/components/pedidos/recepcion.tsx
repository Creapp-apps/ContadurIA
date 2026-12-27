"use client";
import { TriangleAlert } from "lucide-react";
import { useState, useTransition } from "react";
import { recibirPedido } from "@/app/(app)/pedidos/actions";
import { InputMask } from "@/components/ui/input-mask";
import { btnGhost, btnPrimary, td, th } from "@/components/ui/page";
import { parseNum } from "@/lib/num";
import { formatPesos } from "@/lib/pesos";
import { cn } from "@/lib/utils";
import type { Database } from "@/types/database";

type Item = Database["public"]["Tables"]["pedido_items"]["Row"];
const cant = (n: number) => n.toLocaleString("es-AR", { maximumFractionDigits: 3 });
const nombre = (i: Item) => (i.color ? `${i.descripcion} (${i.color})` : i.descripcion);

export function Recepcion({ pedidoId, items, onCancel, onDone }: { pedidoId: string; items: Item[]; onCancel: () => void; onDone: () => void }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [valores, setValores] = useState<Record<string, string>>(() => Object.fromEntries(items.map((i) => [i.id, String(Number(i.cantidad)).replace(".", ",")])));
  const leido = (i: Item) => (valores[i.id].trim() ? parseNum(valores[i.id]) : NaN);
  const difieren = items.filter((i) => !Number.isNaN(leido(i)) && leido(i) !== Number(i.cantidad));

  const confirmar = (e: React.FormEvent) => {
    e.preventDefault(); setError(null);
    if (items.some((i) => Number.isNaN(leido(i)))) { setError("Completá la cantidad de cada producto. Si no llegó, poné 0."); return; }
    start(async () => {
      const r = await recibirPedido(pedidoId, Object.fromEntries(items.map((i) => [i.id, leido(i)])));
      if (!r.ok) setError(r.error); else onDone();
    });
  };

  return (
    <form onSubmit={confirmar} className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 space-y-3 overflow-auto px-6 pb-4">
        <p className="text-ink-60">Anotá cuánto llegó de cada producto. Se usan las cantidades y precios guardados: si cambiaste algo del pedido, guardalo antes.</p>
        <table className="w-full text-sm">
          <thead><tr><th className={th}>Producto</th><th className={th + " text-right"}>Pedido</th><th className={th + " text-right"}>Llegó</th></tr></thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.id} className="border-t border-line">
                <td className={td}>{nombre(i)}</td>
                <td className={td + " text-right tabular-nums"}>{cant(Number(i.cantidad))}</td>
                <td className="w-28 py-1">
                  <InputMask mascara="cantidad4" aria-label={`Cantidad recibida de ${nombre(i)}`} value={valores[i.id]} onChange={(e) => { const valor = e.currentTarget.value; setValores((v) => ({ ...v, [i.id]: valor })); }}
                    className={cn("h-9 w-full rounded-lg border bg-white px-2 text-right tabular-nums outline-none focus:ring-2 focus:ring-ink/10", leido(i) !== Number(i.cantidad) ? "border-[#c2410c]" : "border-line")} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {difieren.length > 0 && <p className="flex gap-2 rounded-xl bg-snow-yellow p-3 text-sm"><TriangleAlert className="mt-0.5 size-4 flex-none" /> Hay diferencias con lo pedido. El stock, el total y el pago pendiente se calculan con lo que llegó.</p>}
        <p className="text-xs text-ink-40">Al confirmar, la compra queda registrada y ya no se puede modificar. Si el faltante llega después, cargalo como un pedido nuevo.</p>
      </div>
      <div className="flex items-center gap-3 border-t border-line px-6 py-4">
        {error && <p role="alert" className="text-xs text-[#c0392b]">{error}</p>}
        <button type="button" onClick={onCancel} className={btnGhost + " ml-auto"}>Cancelar</button>
        <button type="submit" disabled={pending} className={btnPrimary}>{pending ? "Registrando…" : "Confirmar recepción"}</button>
      </div>
    </form>
  );
}

export function ResumenRecepcion({ pedido, items }: { pedido: Database["public"]["Tables"]["pedidos_compra"]["Row"]; items: Item[] }) {
  const difieren = items.filter((i) => Number(i.cantidad_recibida ?? i.cantidad) !== Number(i.cantidad));
  return (
    <section className={cn("rounded-card p-5", difieren.length ? "bg-snow-yellow" : "bg-snow-green")}>
      <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
        <h2 className="font-semibold">{difieren.length ? "Recibido con diferencias: revisar reclamo" : "Recibido completo"}</h2>
        <span className="ml-auto text-ink-60">Pedido {formatPesos(Number(pedido.total_pedido ?? pedido.total))}</span>
        <span className="font-semibold">Recibido {formatPesos(Number(pedido.total))}</span>
      </div>
      {difieren.length > 0 && (
        <ul className="mt-2 space-y-1 text-sm">
          {difieren.map((i) => {
            const d = Number(i.cantidad_recibida) - Number(i.cantidad);
            return <li key={i.id}>{nombre(i)}: pedido {cant(Number(i.cantidad))}, llegó {cant(Number(i.cantidad_recibida))} ({d < 0 ? `faltan ${cant(-d)}` : `sobran ${cant(d)}`} · {formatPesos(Math.abs(d) * Number(i.precio_unitario))})</li>;
          })}
        </ul>
      )}
    </section>
  );
}
