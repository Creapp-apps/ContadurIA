"use client";
import type { Viene } from "@/lib/reposicion-minimos";
import { AnimatePresence, motion } from "motion/react";
import { Boxes, Pencil, Plus, RotateCcw, SlidersHorizontal, Trash2 } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { ajustarStock, eliminarProducto, guardarProducto, restaurarProducto } from "@/app/(app)/stock/actions";
import { Checkbox } from "@/components/ui/checkbox";
import { Drawer } from "@/components/ui/drawer";
import { Field, SelectField } from "@/components/ui/fields";
import { NoVendible, type Fallado } from "./no-vendible";
import { Badge, Empty, PageHeader, Segmented, Stat, btnGhost, btnPrimary, td, th } from "@/components/ui/page";
import { confirmar } from "@/lib/confirmar";
import { formatARS, formatNum } from "@/lib/format";
import { parseNum } from "@/lib/num";
import type { Database } from "@/types/database";
import { cn } from "@/lib/utils";

export type FilaStock = Omit<Database["public"]["Tables"]["productos"]["Row"], "costo_actual" | "precio_venta" | "stock_minimo"> & { costo_actual: number; precio_venta: number | null; stock_minimo: number; stock: number; vendidas: number; viene: Viene | null; compra: Compra | null; sinPagar: { unidades: number; valor: number } | null };
export type Compra = { numero: number; base: number; envio: number; otros: number; impuestos: number; real: number };
const TIPOS = [["materia_prima", "Materia prima"], ["insumo", "Insumo"], ["producto_terminado", "Producto terminado"]] as const;
const tipoLabel = Object.fromEntries(TIPOS);

export function StockView({ filas, nuevos, fallados, ventasLiquidacion, puedeEscribir }: { nuevos: (Viene & { nombre: string; color: string | null })[]; filas: FilaStock[]; fallados: Fallado[]; ventasLiquidacion: number; puedeEscribir: boolean }) {
  const malas = Math.round(fallados.reduce((s, f) => s + (f.enReclamo ? f.unidades : f.quedan), 0) * 1000) / 1000;
  const [filtro, setFiltro] = useState("todos");
  const [edit, setEdit] = useState<{ abierto: boolean; p: FilaStock | null }>({ abierto: false, p: null });
  const [ajuste, setAjuste] = useState<FilaStock | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [borrando, startBorrado] = useTransition();
  const eliminar = async (f: FilaStock) => {
    const mensaje = `Sale del stock${f.stock ? ` y su cantidad (${formatNum(f.stock, f.stock % 1 ? 2 : 0)} ${f.unidad}) queda en cero` : ""}. Las compras y el historial no se borran.`;
    if (!(await confirmar({ titulo: `¿Eliminar ${f.nombre}?`, mensaje, confirmar: "Eliminar", peligro: true }))) return;
    setError(null);
    startBorrado(async () => { const r = await eliminarProducto(f.id); if (!r.ok) setError(r.error); });
  };
  const restaurar = (f: FilaStock) => startBorrado(async () => { setError(null); const r = await restaurarProducto(f.id); if (!r.ok) setError(r.error); });
  const visibles = useMemo(() => filas.filter((f) => filtro === "todos" ? f.activo : filtro === "reponer" ? f.activo && f.stock < f.stock_minimo : filtro === "porpagar" ? f.activo && !!f.sinPagar : filtro === "inactivos" ? !f.activo : f.activo && f.tipo === filtro), [filas, filtro]);
  const activos = filas.filter((f) => f.activo);
  const bajos = activos.filter((f) => f.stock < f.stock_minimo);
  const porPagar = activos.filter((f) => f.sinPagar);
  const deuda = porPagar.reduce((s, f) => s + f.sinPagar!.valor, 0);

  return (
    <>
      <PageHeader title="Stock y reposición" subtitle={`${activos.length} productos activos`}
        action={puedeEscribir && <button onClick={() => setEdit({ abierto: true, p: null })} className={btnPrimary}><Plus className="size-4" /> Nuevo producto</button>} />
      <div className={cn("grid gap-4", ["grid-cols-3", "grid-cols-4", "grid-cols-5"][(porPagar.length ? 1 : 0) + (malas ? 1 : 0)])}>
        <Stat i={1} label="Productos activos" value={activos.length} />
        <Stat i={2} tone={bajos.length ? "red" : "green"} label="Para reponer" value={bajos.length} hint={bajos.length ? "Bajo el stock mínimo" : "Todo en orden"} />
        <Stat i={3} tone="violet" label="Terminados" value={activos.filter((f) => f.tipo === "producto_terminado").length} />
        {porPagar.length > 0 && <button type="button" onClick={() => setFiltro("porpagar")} className="grid cursor-pointer text-left"><Stat i={4} tone="red" label="Stock sin pagar" value={formatARS(deuda)} hint="Tocá para ver los productos" /></button>}
        {malas > 0 && <button type="button" onClick={() => setFiltro("novendible")} className="grid cursor-pointer text-left"><Stat i={5} tone="red" label="No vendible" value={formatNum(malas, malas % 1 ? 2 : 0)} hint="Fallado o en reclamo" /></button>}
      </div>
      <Segmented id="filtro-stock" value={filtro} onChange={setFiltro}
        options={[["todos", "Todos"], ["reponer", `Reponer (${bajos.length})`], ["porpagar", `Por pagar (${porPagar.length})`], ["materia_prima", "Materia prima"], ["insumo", "Insumos"], ["producto_terminado", "Terminados"], ["novendible", `No vendible (${formatNum(malas, malas % 1 ? 2 : 0)})`], ["inactivos", "Eliminados"]]} />
      {error && <p role="alert" className="rounded-xl bg-snow-red px-4 py-2 text-sm text-[#c0392b]">{error}</p>}
      {filtro === "novendible" ? <NoVendible items={fallados} ventasLiquidacion={ventasLiquidacion} puedeEscribir={puedeEscribir} /> : filas.length === 0 ? (
        <Empty icon={Boxes} title="Todavía no cargaste productos" text="Cargá tus materias primas, insumos y productos terminados.">
          {puedeEscribir && <button onClick={() => setEdit({ abierto: true, p: null })} className={btnPrimary + " mx-auto"}>Nuevo producto</button>}
        </Empty>
      ) : (
        <div className="overflow-x-auto rounded-card bg-wash p-2">
          <table className="w-full min-w-[960px]">
            <thead><tr><th className={th}>Código</th><th className={th}>Producto</th><th className={th}>Tipo</th><th className={th + " text-right"}>Stock</th><th className={th + " text-right"}>En camino</th><th className={th + " text-right"}>Vendidas</th><th className={th + " text-right"}>Mínimo</th><th className={th + " text-right"}>Último precio</th><th className={th}>Estado</th><th className={th} /></tr></thead>
            <tbody>
              <AnimatePresence initial>
                {visibles.map((f, i) => {
                  const bajo = f.stock < f.stock_minimo;
                  const falta = Math.max(f.stock_minimo - f.stock, 0);
                  const pct = f.stock_minimo > 0 ? Math.min(f.stock / (f.stock_minimo * 2), 1) : 1;
                  return (
                    <motion.tr key={f.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ delay: Math.min(i, 12) * 0.03 }} className={cn("border-t border-line hover:bg-black/[.03]", !f.activo && "opacity-55")}>
                      <td className={td + " text-ink-40"}>{f.sku}</td>
                      <td className={td}><b className="font-medium">{f.nombre}</b>{f.liquidacion && <span className="ml-2 rounded-full bg-[#fef08a] px-2 py-0.5 text-[11px] font-semibold text-[#713f12]">Liquidación</span>}{f.color && <span className="block text-xs text-ink-40">{f.color}</span>}</td>
                      <td className={td}>{tipoLabel[f.tipo]}</td>
                      <td className={td + " text-right"}>
                        <span className="tabular-nums">{formatNum(f.stock, f.stock % 1 ? 2 : 0)} <span className="text-xs text-ink-40">{f.unidad}</span></span>
                        {f.sinPagar && <span className="mt-1 ml-auto block w-fit rounded-full bg-[#fef08a] px-2 py-0.5 text-[11px] font-semibold text-[#713f12]" title={`Falta pagar ${formatARS(f.sinPagar.valor)} del costo`}>{formatNum(f.sinPagar.unidades, f.sinPagar.unidades % 1 ? 2 : 0)} sin pagar · {formatARS(f.sinPagar.valor)}</span>}
                        <span className="mt-1 ml-auto block h-1 w-20 overflow-hidden rounded bg-black/10"><motion.span initial={{ width: 0 }} animate={{ width: `${pct * 100}%` }} transition={{ duration: 0.9, delay: 0.2 }} className={cn("block h-full", bajo ? "bg-[#e57373]" : "bg-ink")} /></span>
                      </td>
                      <td className={td + " text-right"}><PorLlegar v={f.viene} /></td>
                      <td className={td + " text-right tabular-nums text-ink-60"}>{f.vendidas ? formatNum(f.vendidas, f.vendidas % 1 ? 2 : 0) : "—"}</td>
                      <td className={td + " text-right tabular-nums text-ink-60"}>{formatNum(f.stock_minimo, 0)}</td>
                      <td className={td + " text-right tabular-nums"}><b className="font-semibold">{formatARS(f.costo_actual)}</b>{f.compra && <Desglose c={f.compra} />}</td>
                      <td className={td}>{!f.activo ? <Badge>Eliminado</Badge> : bajo ? <><Badge tone="red">Reponer {formatNum(falta, 0)}</Badge>{f.viene && f.stock + total(f.viene) >= f.stock_minimo && <span className="mt-1 block text-[11px] font-medium text-[#854d0e]">Cubierto con lo que viene</span>}</> : <Badge tone="green">En stock</Badge>}</td>
                      <td className={td + " text-right"}>
                        <span className="inline-flex gap-1">
                          {puedeEscribir && <button aria-label={`Ajustar stock de ${f.nombre}`} title="Ajustar stock" onClick={() => setAjuste(f)} className="grid size-8 place-items-center rounded-lg text-ink-60 hover:bg-black/5"><SlidersHorizontal className="size-4" /></button>}
                          <button aria-label={`Editar ${f.nombre}`} onClick={() => setEdit({ abierto: true, p: f })} className="grid size-8 place-items-center rounded-lg text-ink-60 hover:bg-black/5"><Pencil className="size-4" /></button>
                          {puedeEscribir && (f.activo
                            ? <button aria-label={`Eliminar ${f.nombre}`} title="Eliminar" disabled={borrando} onClick={() => void eliminar(f)} className="grid size-8 place-items-center rounded-lg text-ink-60 hover:bg-snow-red hover:text-[#c0392b]"><Trash2 className="size-4" /></button>
                            : <button aria-label={`Restaurar ${f.nombre}`} title="Restaurar" disabled={borrando} onClick={() => restaurar(f)} className="grid size-8 place-items-center rounded-lg text-ink-60 hover:bg-black/5"><RotateCcw className="size-4" /></button>)}
                        </span>
                      </td>
                    </motion.tr>
                  );
                })}
              </AnimatePresence>
            </tbody>
          </table>
          {visibles.length === 0 && <p className="p-8 text-center text-ink-40">No hay productos en esta vista.</p>}
        </div>
      )}
      {filtro === "todos" && nuevos.length > 0 && (
        <section aria-label="Pedidos de productos que no están en Stock" className="rounded-card bg-wash p-4">
          <h2 className="font-semibold">En camino y todavía sin ficha en Stock</h2>
          <p className="text-xs text-ink-40">Aparecen en la tabla cuando pasen el control de calidad.</p>
          <ul className="mt-2 space-y-1 text-sm">{nuevos.map((n) => <li key={`${n.nombre}|${n.color}`} className="flex gap-3 rounded-lg bg-white px-3 py-2"><span className="min-w-0 flex-1 truncate">{n.nombre}{n.color ? ` (${n.color})` : ""}</span><PorLlegar v={n} /></li>)}</ul>
        </section>
      )}
      <Drawer open={edit.abierto} onClose={() => setEdit((e) => ({ ...e, abierto: false }))} title={edit.p ? edit.p.nombre : "Nuevo producto"} subtitle={edit.p?.sku}>
        <ProductoForm key={edit.p?.id ?? "nuevo"} p={edit.p} puedeEscribir={puedeEscribir} onDone={() => setEdit((e) => ({ ...e, abierto: false }))} />
      </Drawer>
      <Drawer open={!!ajuste} onClose={() => setAjuste(null)} title="Ajustar stock" subtitle={ajuste?.nombre} width={440}>
        {ajuste && <AjusteForm key={ajuste.id} p={ajuste} onDone={() => setAjuste(null)} />}
      </Drawer>
    </>
  );
}

const total = (v: Viene) => v.pedidas + v.enCamino + v.porControlar;
/** Pedido y todavía sin entrar al stock, separado por etapa para no pedirlo dos veces. */
function PorLlegar({ v }: { v: Viene | null }) {
  if (!v) return <span className="text-ink-40">—</span>;
  const partes = [["en camino", v.enCamino, "text-[#854d0e]"], ["sin despachar", v.pedidas, "text-ink-60"], ["por controlar", v.porControlar, "text-[#1d4ed8]"]] as const;
  return <span className="block text-right text-xs tabular-nums">{partes.filter(([, n]) => n > 0).map(([l, n, c]) => <span key={l} className={cn("block whitespace-nowrap font-medium", c)}>{formatNum(n, n % 1 ? 2 : 0)} {l}</span>)}</span>;
}

/** De qué se compone el costo real por unidad en la última compra. */
function Desglose({ c }: { c: Compra }) {
  const partes = [["Precio", c.base, "#1c1917"], ["Envío", c.envio, "#ea580c"], ["Otros cargos", c.otros, "#7c3aed"], ["Impuestos", c.impuestos, "#0891b2"]] as const;
  const visibles = partes.filter(([n, v]) => v > 0 || n === "Envío");
  return (
    <span className="mt-1 ml-auto block w-44 text-xs font-normal">
      <span className="flex h-1.5 overflow-hidden rounded-full bg-black/10" aria-hidden>
        {visibles.map(([n, v, color]) => <motion.span key={n} initial={{ width: 0 }} animate={{ width: `${(v / (c.real || 1)) * 100}%` }} transition={{ duration: 0.8, delay: 0.2 }} style={{ background: color }} className="block h-full" />)}
      </span>
      {visibles.map(([n, v, color]) => (
        <span key={n} className="mt-0.5 flex items-center gap-1.5 text-ink-60"><span className="size-1.5 flex-none rounded-full" style={{ background: color }} />{n}<span className="ml-auto">{formatARS(v)}</span></span>
      ))}
      <span className="mt-0.5 block text-ink-40">Compra #{String(c.numero).padStart(5, "0")}</span>
    </span>
  );
}

function ProductoForm({ p, puedeEscribir, onDone }: { p: FilaStock | null; puedeEscribir: boolean; onDone: () => void }) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState<{ campo?: string; msg: string } | null>(null);
  const submit = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const f = new FormData(ev.currentTarget), g = (k: string) => String(f.get(k) ?? "");
    const n = (k: string) => parseNum(g(k));
    const pv = g("precio_venta").trim();
    start(async () => {
      const r = await guardarProducto({
        id: p?.id ?? null, nombre: g("nombre"), color: g("color"), tipo: g("tipo"), unidad: g("unidad"),
        costo_actual: n("costo_actual"), precio_venta: pv === "" ? null : parseNum(pv), stock_minimo: n("stock_minimo"),
        stock_inicial: p ? null : n("stock_inicial") || null, activo: f.get("activo") === "on",
      });
      if (!r.ok) setErr({ campo: r.campo, msg: r.error }); else onDone();
    });
  };
  return (
    <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
      <fieldset disabled={!puedeEscribir} className="flex-1 space-y-3 overflow-auto px-6 pb-6">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <span className="mb-1 block text-xs text-ink-60">Código interno</span>
            <p className="flex h-10 items-center rounded-lg bg-wash px-3 tabular-nums text-ink-60">{p?.sku ?? "Se asigna solo"}</p>
          </div>
          <SelectField name="tipo" label="Tipo" options={TIPOS} placeholder={null} defaultValue={p?.tipo ?? "materia_prima"} />
        </div>
        <Field name="nombre" label="Nombre *" defaultValue={p?.nombre} required autoFocus />
        <div className="grid grid-cols-2 gap-3">
          <Field name="color" label="Color" defaultValue={p?.color ?? ""} />
          <Field name="unidad" label="Unidad *" defaultValue={p?.unidad ?? "unidad"} required />
          <Field name="costo_actual" label="Costo real actual ($)" mascara="importe" defaultValue={p?.costo_actual ?? 0} hint="Se actualiza solo al recibir pedidos." />
          <Field name="precio_venta" label="Precio de venta ($)" mascara="importe" defaultValue={p?.precio_venta ?? ""} />
          <Field name="stock_minimo" label="Stock mínimo" mascara="cantidad" defaultValue={p?.stock_minimo ?? 0} />
          {!p && <Field name="stock_inicial" label="Stock inicial" mascara="cantidad" defaultValue="" hint="Opcional." />}
        </div>
        {p && <Checkbox className="items-center pt-2" name="activo" defaultChecked={p.activo} label="Producto activo" />}
        {!p && <input type="hidden" name="activo" value="on" />}
      </fieldset>
      <div className="flex items-center gap-3 border-t border-line px-6 py-4">
        {err && !err.campo && <p role="alert" className="mr-auto text-xs text-[#c0392b]">{err.msg}</p>}
        <button type="button" onClick={onDone} className={btnGhost + " ml-auto"}>Cancelar</button>
        {puedeEscribir && <button type="submit" disabled={pending} className={btnPrimary}>{pending ? "Guardando…" : p ? "Guardar cambios" : "Crear producto"}</button>}
      </div>
    </form>
  );
}

function AjusteForm({ p, onDone }: { p: FilaStock; onDone: () => void }) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const submit = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const f = new FormData(ev.currentTarget);
    start(async () => { const r = await ajustarStock(p.id, parseNum(String(f.get("cantidad"))), String(f.get("nota") ?? "")); if (!r.ok) setErr(r.error); else onDone(); });
  };
  return (
    <form onSubmit={submit} className="flex flex-1 flex-col">
      <div className="flex-1 space-y-3 px-6">
        <p className="text-ink-60">Stock actual: <b className="text-ink">{formatNum(p.stock, 2)} {p.unidad}</b></p>
        <Field name="cantidad" label="Cantidad a sumar o restar" mascara="ajuste" placeholder="Ej: 5 o -2" autoFocus required hint="Usá un número negativo para restar." />
        <Field name="nota" label="Motivo" placeholder="Conteo físico, rotura, devolución…" />
      </div>
      <div className="flex items-center gap-3 border-t border-line px-6 py-4">
        {err && <p role="alert" className="mr-auto text-xs text-[#c0392b]">{err}</p>}
        <button type="button" onClick={onDone} className={btnGhost + " ml-auto"}>Cancelar</button>
        <button type="submit" disabled={pending} className={btnPrimary}>{pending ? "Guardando…" : "Registrar ajuste"}</button>
      </div>
    </form>
  );
}
