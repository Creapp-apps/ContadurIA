"use client";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Ban, Banknote, History, Lock, PackageCheck, PackageMinus, PackagePlus, Pencil, Sparkles, TrendingDown, TrendingUp, TriangleAlert, Truck, Wallet, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { Segmented } from "@/components/ui/page";
import type { Detalle, Suceso, Tipo } from "@/lib/historial";
import { formatPesos } from "@/lib/pesos";
import { cn } from "@/lib/utils";

const ZONA = "America/Argentina/Buenos_Aires";
const hora = new Intl.DateTimeFormat("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: ZONA });
const dia = new Intl.DateTimeFormat("es-AR", { weekday: "long", day: "numeric", month: "long", timeZone: ZONA });
const RESORTE = { type: "spring", stiffness: 420, damping: 26 } as const;

// Orden = qué ícono representa al suceso cuando trae varias cosas.
const TIPOS: [Tipo, LucideIcon, string][] = [
  ["alerta", TriangleAlert, "bg-[#c0392b]"], ["anulado", Ban, "bg-[#c0392b]"], ["pago", Banknote, "bg-[#15803d]"], ["estado", Truck, "bg-[#ca8a04]"], ["deuda", Wallet, "bg-[#c2410c]"], ["creado", Sparkles, "bg-[#16a34a]"], ["recibido", PackageCheck, "bg-[#16a34a]"],
  ["quitado", PackageMinus, "bg-[#c0392b]"], ["agregado", PackagePlus, "bg-[#16a34a]"], ["modificado", Pencil, "bg-[#2563eb]"], ["dato", Pencil, "bg-[#7c3aed]"], ["total", Wallet, "bg-ink"],
];
type Filtro = "todo" | "estados" | "productos" | "importes";
const FILTROS: Record<Exclude<Filtro, "todo">, Tipo[]> = {
  estados: ["alerta", "creado", "estado", "deuda", "anulado", "recibido"],
  productos: ["agregado", "quitado", "modificado", "recibido"],
  importes: ["total", "dato", "deuda", "pago"],
};

export function HistorialPedido({ sucesos }: { sucesos: Suceso[] }) {
  const [filtro, setFiltro] = useState<Filtro>("todo");
  const visibles = filtro === "todo" ? sucesos : sucesos.filter((s) => s.detalles.some((d) => FILTROS[filtro].includes(d.tipo)));
  // Del más viejo al más nuevo, para la evolución del total.
  const totales = [...sucesos].reverse().flatMap((s) => s.detalles.filter((d) => d.tipo === "total" && d.valor).map((d) => ({ id: s.id, valor: d.valor!.a, cuando: s.cuando })));
  const maximo = Math.max(1, ...totales.map((t) => t.valor));

  return (
    <section className="rounded-card bg-wash p-5">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-semibold"><History className="size-4" /> Historial del pedido
            <motion.span key={sucesos.length} initial={{ scale: 1.5 }} animate={{ scale: 1 }} transition={RESORTE} className="rounded-full bg-ink px-2 text-xs font-medium tabular-nums text-white">{sucesos.length}</motion.span></h2>
          <p className="flex items-center gap-1 text-xs text-ink-40"><Lock className="size-3" /> Se registra solo. No se puede editar.</p>
        </div>
        <div className="ml-auto"><Segmented id="filtro-historial" value={filtro} onChange={setFiltro} options={[["todo", "Todo"], ["estados", "Estados"], ["productos", "Productos"], ["importes", "Importes"]]} /></div>
      </div>

      {totales.length > 1 && (
        <div className="mb-4 rounded-xl bg-white p-3">
          <p className="mb-2 text-xs text-ink-40">Cómo fue cambiando el total</p>
          <div className="flex h-24 items-end gap-2">
            {totales.map((t, i) => (
              <div key={`${t.id}-${i}`} className="group flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${formatPesos(t.valor)} · ${hora.format(new Date(t.cuando))}`}>
                <span className={cn("text-[11px] tabular-nums transition-opacity", i === totales.length - 1 ? "font-semibold" : "opacity-0 group-hover:opacity-100")}>{formatPesos(t.valor)}</span>
                <motion.span initial={{ height: 0 }} animate={{ height: `${Math.max(6, (t.valor / maximo) * 68)}%` }} transition={{ ...RESORTE, damping: 16, delay: i * 0.08 }}
                  className={cn("w-full max-w-10 rounded-t-md transition-colors", i === totales.length - 1 ? "bg-[#c2410c]" : "bg-ink/15 group-hover:bg-[#fb923c]")} />
              </div>
            ))}
          </div>
        </div>
      )}

      {visibles.length === 0 ? <p className="py-4 text-center text-ink-40">{sucesos.length ? "No hay movimientos de ese tipo." : "Todavía no hay movimientos."}</p> : (
        <ol className="max-h-[460px] overflow-y-auto overflow-x-hidden pr-1">
          <AnimatePresence mode="popLayout">
            {visibles.map((s, i) => {
              const [, Icono, color] = TIPOS.find(([t]) => s.detalles.some((d) => d.tipo === t)) ?? TIPOS[TIPOS.length - 1];
              const fecha = dia.format(new Date(s.cuando));
              const nuevoDia = i === 0 || dia.format(new Date(visibles[i - 1].cuando)) !== fecha;
              return (
                <motion.li key={s.id} layout initial={{ opacity: 0, x: -24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 40 }} transition={{ ...RESORTE, delay: Math.min(i, 8) * 0.06 }}>
                  {nuevoDia && <p className="my-2 flex items-center gap-3 text-[11px] font-medium uppercase tracking-wide text-ink-40 before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">{fecha}</p>}
                  <div className="flex gap-3">
                    <div className="flex flex-col items-center">
                      <motion.span initial={{ scale: 0, rotate: -45 }} animate={{ scale: 1, rotate: 0 }} transition={{ ...RESORTE, damping: 14, delay: Math.min(i, 8) * 0.06 + 0.1 }}
                        className={cn("relative grid size-9 flex-none place-items-center rounded-xl text-white shadow-sm", color)}>
                        {i === 0 && filtro === "todo" && <motion.span aria-hidden animate={{ scale: [1, 1.7], opacity: [0.45, 0] }} transition={{ duration: 1.6, repeat: Infinity, ease: "easeOut" }} className={cn("absolute inset-0 rounded-xl", color)} />}
                        <Icono className="relative size-4" />
                      </motion.span>
                      {i < visibles.length - 1 && <motion.span aria-hidden initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ duration: 0.4, delay: Math.min(i, 8) * 0.06 + 0.2 }} className="w-0.5 flex-1 origin-top bg-line" />}
                    </div>
                    <motion.div whileHover={{ x: 3 }} transition={RESORTE} className="mb-3 min-w-0 flex-1 rounded-xl border border-black/[.05] bg-white p-3 transition-shadow hover:shadow-md">
                      <p className="mb-2 flex items-center gap-2 text-xs text-ink-40">
                        <span aria-hidden className="grid size-5 flex-none place-items-center rounded-full bg-ink text-[10px] font-semibold uppercase text-white">{s.quien.slice(0, 1)}</span>
                        <span className="truncate font-medium text-ink-60">{s.quien}</span>
                        <span className="ml-auto flex-none tabular-nums">{hora.format(new Date(s.cuando))}</span>
                      </p>
                      <ul className="space-y-1.5">{s.detalles.map((d, k) => <Linea key={k} d={d} />)}</ul>
                    </motion.div>
                  </div>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ol>
      )}
    </section>
  );
}

function Linea({ d }: { d: Detalle }) {
  const chip = "rounded-md px-1.5 py-0.5 text-xs tabular-nums";
  if (d.tipo === "total") {
    const dif = d.valor ? d.valor.a - d.valor.de : 0;
    const Flecha = dif < 0 ? TrendingDown : TrendingUp;
    return (
      <li className="mt-2 flex flex-wrap items-center gap-2 border-t border-line pt-2 text-sm">
        <span className="text-ink-60">{d.titulo}</span>
        <span className="font-semibold tabular-nums">{d.a}</span>
        {dif !== 0 && <span className={cn(chip, "ml-auto flex items-center gap-1 font-medium", dif > 0 ? "bg-snow-red text-[#c0392b]" : "bg-snow-green text-[#15803d]")}>
          <Flecha className="size-3" />{dif > 0 ? "+" : "−"}{formatPesos(Math.abs(dif))}</span>}
      </li>
    );
  }
  if (d.tipo === "alerta") return <li className="rounded-lg border border-[#c0392b]/40 bg-snow-red px-2.5 py-1.5 text-sm font-semibold text-[#c0392b]">{d.titulo}</li>;
  return (
    <li className="flex flex-wrap items-center gap-1.5 text-sm">
      <span className="mr-0.5">{d.titulo}</span>
      {d.de !== undefined && <span className={cn(chip, "bg-wash text-ink-40 line-through")}>{d.de}</span>}
      {d.de !== undefined && d.a !== undefined && <ArrowRight className="size-3 text-ink-40" />}
      {d.a !== undefined && <span className={cn(chip, "bg-[#c2410c]/10 font-medium text-[#c2410c]")}>{d.a}</span>}
    </li>
  );
}
