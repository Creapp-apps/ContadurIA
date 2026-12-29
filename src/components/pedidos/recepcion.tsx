"use client";
import { TriangleAlert, Truck } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { DatePicker } from "@/components/ui/date-picker";
import { Justificacion, justificado } from "./justificacion";
import { desdeElPedido, hoyAR } from "@/lib/fechas";
import { recibirPedido, saldoPedido } from "@/app/(app)/pedidos/actions";
import { Checkbox } from "@/components/ui/checkbox";
import { InputMask } from "@/components/ui/input-mask";
import { motion } from "motion/react";
import { btnGhost, btnPrimary, td, th } from "@/components/ui/page";
import { parseNum } from "@/lib/num";
import { formatPesos } from "@/lib/pesos";
import { cn } from "@/lib/utils";
import type { Database } from "@/types/database";

type Item = Database["public"]["Tables"]["pedido_items"]["Row"];
const cant = (n: number) => n.toLocaleString("es-AR", { maximumFractionDigits: 3 });
const nombre = (i: Item) => (i.color ? `${i.descripcion} (${i.color})` : i.descripcion);

export function Recepcion({ pedidoId, desde, items, onCancel, onDone }: { pedidoId: string; desde: string; items: Item[]; onCancel: () => void; onDone: () => void }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [valores, setValores] = useState<Record<string, string>>(() => Object.fromEntries(items.map((i) => [i.id, String(Number(i.cantidad)).replace(".", ",")])));
  const leido = (i: Item) => (valores[i.id].trim() ? parseNum(valores[i.id]) : NaN);
  const difieren = items.filter((i) => !Number.isNaN(leido(i)) && leido(i) !== Number(i.cantidad));

  const [cuenta, setCuenta] = useState<Awaited<ReturnType<typeof saldoPedido>>>(null);
  const [motivo, setMotivo] = useState("");
  const [llegada, setLlegada] = useState(hoyAR);
  const [motivoFecha, setMotivoFecha] = useState("");
  const rara = llegada < desde;
  const [asumo, setAsumo] = useState(false);
  useEffect(() => { void saldoPedido(pedidoId).then(setCuenta); }, [pedidoId]);
  // El saldo se mueve con lo que llegó: si faltó mercadería, se debe menos.
  // En dólares el pendiente se mide en US$ y los pesos se estiman a la última cotización.
  const saldoUsd = cuenta?.usd ? cuenta.usd.saldo + items.reduce((s, i) => s + Number(i.precio_usd) * ((Number.isNaN(leido(i)) ? Number(i.cantidad) : leido(i)) - Number(i.cantidad)), 0) : 0;
  const saldo = cuenta?.usd ? Math.round((cuenta.usd.restoArs + Math.max(0, saldoUsd < 0.01 ? 0 : saldoUsd) * cuenta.usd.cotizacion) * 100) / 100 : cuenta ? Math.round((cuenta.total - cuenta.pagado + items.reduce((s, i) => s + Number(i.precio_unitario) * ((Number.isNaN(leido(i)) ? Number(i.cantidad) : leido(i)) - Number(i.cantidad)), 0)) * 100) / 100 : 0;
  const debe = saldo > 0;
  const falta = !cuenta || (debe && (!motivo.trim() || !asumo)) || (rara && !justificado(motivoFecha));
  const llego = (i: Item) => (Number.isNaN(leido(i)) ? Number(i.cantidad) : leido(i));

  const confirmar = (e: React.FormEvent) => {
    e.preventDefault(); setError(null);
    if (items.some((i) => Number.isNaN(leido(i)))) { setError("Completá la cantidad de cada producto. Si no llegó, poné 0."); return; }
    if (falta) return;
    start(async () => {
      const r = await recibirPedido(pedidoId, Object.fromEntries(items.map((i) => [i.id, leido(i)])), debe ? motivo : "", llegada, rara ? motivoFecha : "");
      if (!r.ok) setError(r.error); else onDone();
    });
  };

  return (
    <form onSubmit={confirmar} className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 space-y-3 overflow-auto px-6 pb-4">
        <p className="text-ink-60">Anotá cuánto llegó de cada producto. Se usan las cantidades y precios guardados: si cambiaste algo del pedido, guardalo antes.</p>
        <div className="w-44 text-sm font-medium">¿Qué día llegó?
          <DatePicker aria-label="Día en que llegó" value={llegada} onChange={(v) => setLlegada(v || hoyAR())} min={desdeElPedido(desde)} max={hoyAR()} avisoMin="La llegada es anterior al pedido o al despacho" className="mt-1 h-9 font-normal" />
        </div>
        {rara && <Justificacion titulo="La llegada es anterior al pedido o al despacho" value={motivoFecha} onChange={setMotivoFecha} />}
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
        {cuenta && <Resumen cuenta={cuenta} saldo={saldo} lineas={items.map((i) => ({ id: i.id, nombre: i.descripcion, cantidad: llego(i), importe: Number(i.precio_unitario) * llego(i) }))} />}
        {debe && (
          <motion.div role="alert" initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1, x: [0, -8, 8, -5, 5, 0] }} transition={{ duration: 0.5 }}
            className="space-y-3 rounded-xl border-2 border-[#c0392b]/60 bg-[#c0392b]/[.06] p-4">
            <p className="flex items-center gap-2 font-semibold text-[#c0392b]"><TriangleAlert className="size-5 flex-none" /> Este pedido todavía tiene saldo pendiente</p>
            <p className="text-sm">Faltan pagar <b className="tabular-nums">{formatPesos(saldo)}</b>. Lo vas a marcar como recibido sin haberlo saldado; la deuda sigue abierta.</p>
            <label className="block text-sm font-medium">¿Por qué todavía falta pagar?
              <textarea rows={2} maxLength={300} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej: el resto se paga con cheque a 30 días" className="mt-1 w-full rounded-lg border border-line bg-white px-3 py-2 font-normal outline-none focus:ring-2 focus:ring-[#c0392b]/30" />
            </label>
            <Checkbox className="items-start gap-2 text-sm" checked={asumo} onChange={setAsumo} label="Entiendo que queda saldo sin pagar y decido recibirlo igual." />
          </motion.div>
        )}
        <p className="text-xs text-ink-40">Al confirmar, la compra queda registrada y ya no se puede modificar. Si el faltante llega después, cargalo como un pedido nuevo.</p>
      </div>
      <div className="flex items-center gap-3 border-t border-line px-6 py-4">
        {error && <p role="alert" className="text-xs text-[#c0392b]">{error}</p>}
        <button type="button" onClick={onCancel} className={btnGhost + " ml-auto"}>Cancelar</button>
        <button type="submit" disabled={pending || falta} className={cn(btnPrimary, debe && "bg-[#c0392b]", falta && "cursor-not-allowed opacity-50")}>{pending ? "Registrando…" : debe ? "Recibir con saldo pendiente" : "Confirmar recepción"}</button>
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

/** De qué se compone lo que hay que pagar: mercadería, envío y demás, menos lo ya pagado. */
function Resumen({ cuenta, saldo, lineas }: { cuenta: NonNullable<Awaited<ReturnType<typeof saldoPedido>>>; saldo: number; lineas: { id: string; nombre: string; cantidad: number; importe: number }[] }) {
  const mercaderia = lineas.reduce((s, l) => s + l.importe, 0);
  const total = mercaderia + cuenta.envio + cuenta.otros + cuenta.impuestos;
  const partes = [["Mercadería", mercaderia, "#1c1917"], ["Envío", cuenta.envio, "#ea580c"], ["Otros cargos", cuenta.otros, "#7c3aed"], ["Impuestos", cuenta.impuestos, "#0891b2"]] as const;
  const visibles = partes.filter(([n, v]) => v > 0 || n === "Envío");
  return (
    <section aria-label="Detalle del importe" className="rounded-xl border border-line bg-wash p-4">
      <div className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-black/10" aria-hidden>
        {visibles.map(([n, v, color], i) => <motion.span key={n} initial={{ width: 0 }} animate={{ width: `${(v / (total || 1)) * 100}%` }} transition={{ duration: 0.8, delay: 0.15 * i, ease: [0.16, 1, 0.3, 1] }} style={{ background: color }} className="block h-full" />)}
      </div>
      <dl className="mt-3 space-y-1.5 text-sm tabular-nums">
        {visibles.map(([n, v, color], i) => (
          <motion.div key={n} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 * i }}>
            <div className={cn("flex items-center gap-2", n === "Envío" && "rounded-lg bg-[#ea580c]/10 px-2 py-1.5 font-semibold text-[#9a3412]")}>
              {n === "Envío" ? <Truck className="size-4 flex-none" /> : <span className="size-2 flex-none rounded-full" style={{ background: color }} />}
              <dt>{n}</dt><dd className="ml-auto">{formatPesos(v)}</dd>
            </div>
            {n === "Mercadería" && lineas.map((l) => (
              <div key={l.id} className="ml-4 flex gap-2 text-xs text-ink-60"><dt className="min-w-0 truncate">{l.cantidad} × {l.nombre}</dt><dd className="ml-auto">{formatPesos(l.importe)}</dd></div>
            ))}
          </motion.div>
        ))}
        <div className="flex border-t border-line pt-2 font-semibold"><dt>Total del pedido</dt><dd className="ml-auto">{formatPesos(total)}</dd></div>
        {cuenta.pagado > 0 && <div className="flex text-[#15803d]"><dt>Ya pagado</dt><dd className="ml-auto">− {formatPesos(cuenta.pagado)}</dd></div>}
        <div className={cn("flex text-base font-bold", saldo > 0 ? "text-[#c0392b]" : "text-[#15803d]")}><dt>{saldo > 0 ? "Falta pagar" : "Saldado"}</dt><dd className="ml-auto">{formatPesos(Math.max(0, saldo))}</dd></div>
      </dl>
    </section>
  );
}
