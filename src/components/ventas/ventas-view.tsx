"use client";
import { AnimatePresence, motion } from "motion/react";
import { Plus, ShoppingBag, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { anularVenta, registrarVenta } from "@/app/(app)/ventas/actions";
import { DatePicker } from "@/components/ui/date-picker";
import { inputCls } from "@/components/ui/fields";
import { InputMask } from "@/components/ui/input-mask";
import { InputPesos, pesosANumero } from "@/components/ui/input-pesos";
import { Empty, PageHeader, Stat, btnGhost, btnPrimary, td, th } from "@/components/ui/page";
import { Select } from "@/components/ui/select";
import type { ProductoStock } from "@/lib/capas";
import { confirmar } from "@/lib/confirmar";
import { fechaCorta, formatARS, formatNum } from "@/lib/format";
import { parseNum } from "@/lib/num";
import { valuar } from "@/lib/valuacion";
import { cn } from "@/lib/utils";

export type Venta = { id: string; numero: number; fecha: string; cliente: string | null; total: number; anulada: boolean; items: { producto: string; cantidad: number; precio: number }[] };
type Fila = { producto: string; cantidad: string; precio: string };
const VACIA: Fila = { producto: "", cantidad: "", precio: "" };
const cant = (n: number) => formatNum(n, n % 1 ? 2 : 0);
const der = td + " text-right tabular-nums", cab = th + " text-right";

export function VentasView({ ventas, stock, puedeEscribir, hoy }: { ventas: Venta[]; stock: ProductoStock[]; puedeEscribir: boolean; hoy: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [fecha, setFecha] = useState(hoy);
  const [cliente, setCliente] = useState("");
  const [filas, setFilas] = useState<Fila[]>([VACIA]);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);

  // Costo (al último precio de compra) de cada venta ya registrada y unidades disponibles por producto.
  const { costos, disponibles } = useMemo(() => {
    const costos = new Map<string, number>(), disponibles = new Map<string, number>();
    for (const p of stock) {
      const v = valuar(p.movimientos, "ultimo");
      disponibles.set(p.id, v.cantidad);
      for (const u of v.usadas) if (u.ref) costos.set(u.ref, (costos.get(u.ref) ?? 0) + u.cantidad * u.costo);
    }
    return { costos, disponibles };
  }, [stock]);

  const calculadas = filas.map((f) => {
    const p = stock.find((x) => x.id === f.producto);
    const cantidad = parseNum(f.cantidad) || 0, precio = pesosANumero(f.precio) || 0;
    const costo = p && cantidad > 0 ? valuar(p.movimientos, "ultimo", cantidad).simuladas.reduce((s, u) => s + u.cantidad * u.costo, 0) : 0;
    return { ...f, cantidad, precio, costo, hay: disponibles.get(f.producto) ?? 0, total: cantidad * precio };
  });
  const total = calculadas.reduce((s, f) => s + f.total, 0), costo = calculadas.reduce((s, f) => s + f.costo, 0);
  const valida = !!fecha && calculadas.every((f, i) => f.producto && f.cantidad > 0 && f.cantidad <= f.hay && filas[i].precio !== "");
  const opciones = (actual: string) => stock.filter((p) => p.id === actual || ((disponibles.get(p.id) ?? 0) > 0 && !filas.some((f) => f.producto === p.id)))
    .map((p) => [p.id, `${p.nombre} · quedan ${cant(disponibles.get(p.id) ?? 0)}`] as [string, string]);
  const cambiar = (i: number, campo: keyof Fila, v: string) => setFilas(filas.map((f, k) => (k === i ? { ...f, [campo]: v } : f)));

  const registrar = (e: React.FormEvent) => {
    e.preventDefault();
    if (!valida) return;
    start(async () => {
      setAviso(null);
      const r = await registrarVenta({ fecha, cliente, items: calculadas.map((f) => ({ producto_id: f.producto, cantidad: f.cantidad, precio: f.precio })) });
      if (!r.ok) return setAviso({ ok: false, texto: r.error });
      setFilas([VACIA]); setCliente(""); setFecha(hoy);
      setAviso({ ok: true, texto: `Venta #${String(r.numero).padStart(5, "0")} registrada. El stock ya se descontó.` });
      router.refresh();
    });
  };
  const anular = async (v: Venta) => {
    if (!(await confirmar({ titulo: `¿Anular la venta #${String(v.numero).padStart(5, "0")}?`, mensaje: "Las unidades vuelven al stock. La venta queda en la lista como anulada.", confirmar: "Anular venta", peligro: true }))) return;
    start(async () => {
      const r = await anularVenta(v.id);
      setAviso(r.ok ? { ok: true, texto: "Venta anulada: las unidades volvieron al stock." } : { ok: false, texto: r.error });
      if (r.ok) router.refresh();
    });
  };

  const validas = ventas.filter((v) => !v.anulada);
  const vendido = validas.reduce((s, v) => s + v.total, 0), costoVendido = validas.reduce((s, v) => s + (costos.get(v.id) ?? 0), 0);
  return (
    <>
      <PageHeader title="Ventas" subtitle="Cada venta descuenta stock. El costo se calcula con el último precio de compra." />
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat i={0} tone="blue" label="Vendido sin IVA" value={formatARS(vendido)} hint={`${validas.length} ${validas.length === 1 ? "venta" : "ventas"}`} />
        <Stat i={1} label="Costo de lo vendido" value={formatARS(costoVendido)} hint="Al último precio de compra" />
        <Stat i={2} tone={vendido - costoVendido < 0 ? "red" : "green"} label="Ganancia bruta" value={formatARS(vendido - costoVendido)} />
      </div>

      <AnimatePresence>
        {aviso && <motion.p role={aviso.ok ? "status" : "alert"} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
          className={cn("rounded-xl px-4 py-2 text-sm font-medium", aviso.ok ? "bg-[#16a34a] text-white" : "bg-snow-red text-[#c0392b]")}>{aviso.texto}</motion.p>}
      </AnimatePresence>

      {puedeEscribir && stock.length > 0 && (
        <form onSubmit={registrar} aria-label="Nueva venta" className="space-y-3 rounded-card bg-wash p-4">
          <h2 className="font-semibold">Nueva venta</h2>
          <div className="flex flex-wrap gap-3">
            <label className="w-44 text-xs font-medium">Fecha<DatePicker aria-label="Fecha de la venta" value={fecha} onChange={setFecha} className="mt-1 w-full" /></label>
            <label className="min-w-[220px] flex-1 text-xs font-medium">Cliente (opcional)<input value={cliente} maxLength={120} onChange={(e) => setCliente(e.target.value)} className={inputCls + " mt-1 h-10"} /></label>
          </div>
          {filas.map((f, i) => (
            <div key={i} className="flex flex-wrap items-end gap-3">
              <label className="min-w-[240px] flex-1 text-xs font-medium">Producto<div className="mt-1"><Select aria-label="Producto" placeholder={null} value={f.producto} onChange={(v) => cambiar(i, "producto", v)} options={[["", "Elegí un producto"], ...opciones(f.producto)]} /></div></label>
              <label className="w-28 text-xs font-medium">Cantidad<InputMask mascara="cantidad" value={f.cantidad} placeholder="1" onChange={(e) => cambiar(i, "cantidad", e.target.value)} className={inputCls + " mt-1 h-10 text-right tabular-nums"} /></label>
              <label className="w-44 text-xs font-medium">Precio unit. sin IVA<InputPesos value={f.precio} onChange={(v) => cambiar(i, "precio", v)} className="mt-1 h-10" /></label>
              <p className="w-32 pb-2 text-right text-sm font-semibold tabular-nums">{formatARS(calculadas[i].total)}</p>
              {filas.length > 1 && <button type="button" aria-label="Quitar producto" onClick={() => setFilas(filas.filter((_, k) => k !== i))} className="mb-0.5 grid size-9 place-items-center rounded-lg text-ink-40 hover:bg-snow-red hover:text-[#c0392b]"><X className="size-4" /></button>}
              {calculadas[i].cantidad > calculadas[i].hay && f.producto && <p role="alert" className="w-full text-xs text-[#c0392b]">Solo quedan {cant(calculadas[i].hay)}.</p>}
            </div>
          ))}
          <button type="button" onClick={() => setFilas([...filas, VACIA])} className={btnGhost + " h-8 bg-white text-xs"}><Plus className="size-3.5" /> Agregar producto</button>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-line pt-3 text-sm tabular-nums">
            <span>Total <b>{formatARS(total)}</b></span><span className="text-ink-60">Costo {formatARS(costo)}</span>
            <span className={cn("font-medium", total - costo < 0 ? "text-[#c0392b]" : "text-[#15803d]")}>Ganancia {formatARS(total - costo)}</span>
            <button type="submit" disabled={!valida || pending} className={btnPrimary + " ml-auto disabled:opacity-50"}>{pending ? "Registrando…" : "Registrar venta"}</button>
          </div>
        </form>
      )}

      {!ventas.length ? (
        <Empty icon={ShoppingBag} title="Todavía no hay ventas" text={stock.length ? "Cargá la primera con el formulario de arriba." : "Primero tiene que entrar mercadería al stock desde Control de calidad."} />
      ) : (
        <section aria-label="Ventas registradas" className="overflow-x-auto rounded-card bg-wash p-2">
          <table className="w-full min-w-[820px]">
            <thead><tr><th className={th}>N°</th><th className={th}>Fecha</th><th className={th}>Cliente</th><th className={th}>Productos</th><th className={cab}>Total</th><th className={cab}>Costo</th><th className={cab}>Ganancia</th><th /></tr></thead>
            <tbody>{ventas.map((v) => (
              <tr key={v.id} className={cn("border-t border-line", v.anulada && "text-ink-40 line-through")}>
                <td className={td}>#{String(v.numero).padStart(5, "0")}</td><td className={td}>{fechaCorta(v.fecha)}</td><td className={td}>{v.cliente ?? "—"}</td>
                <td className={td}>{v.items.map((i) => `${cant(i.cantidad)} × ${i.producto} a ${formatARS(i.precio)}`).join(" · ")}</td>
                <td className={der}>{formatARS(v.total)}</td><td className={der}>{v.anulada ? "—" : formatARS(costos.get(v.id) ?? 0)}</td><td className={der + " font-semibold"}>{v.anulada ? "Anulada" : formatARS(v.total - (costos.get(v.id) ?? 0))}</td>
                <td className={td}>{puedeEscribir && !v.anulada && <button type="button" disabled={pending} onClick={() => void anular(v)} className={btnGhost + " h-8 bg-white text-xs"}>Anular</button>}</td>
              </tr>
            ))}</tbody>
          </table>
        </section>
      )}
    </>
  );
}
