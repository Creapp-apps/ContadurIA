"use client";
import { AnimatePresence, motion } from "motion/react";
import { Calculator, Factory, Plus, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { guardarReceta, producir } from "@/app/(app)/costos/actions";
import { HistorialCompras, type Compra } from "./historial-compras";
import type { Comparacion } from "@/lib/reposicion";
import { CountUp } from "@/components/ui/count-up";
import { Drawer } from "@/components/ui/drawer";
import { Checkbox } from "@/components/ui/checkbox";
import { FilaAnimada } from "@/components/ui/fila-animada";
import { InputMask } from "@/components/ui/input-mask";
import { Select } from "@/components/ui/select";
import { Field, inputCls } from "@/components/ui/fields";
import { Badge, Empty, PageHeader, Segmented, Stat, btnGhost, btnPrimary, td, th } from "@/components/ui/page";
import { fechaCorta, formatARS, formatNum } from "@/lib/format";
import { parseNum } from "@/lib/num";
import { cn } from "@/lib/utils";

type Receta = {
  id: string; nombre: string; activa: boolean; producto_id: string; producto: string; precio_venta: number | null;
  costo_insumos: number; costo_adicional: number; costo_unitario: number;
  items: { insumo_id: string; cantidad: number; merma: number; nombre: string; unidad: string; costo: number }[];
  extras: { tipo: string; descripcion: string; monto: number }[];
};
type Prod = { id: string; nombre: string; tipo: string; unidad: string };
type Hist = { id: string; receta: string; fecha: string; cantidad: number; costo_unitario: number; costo_total: number };
const COLORES = ["#95a4fc", "#b1e3ff", "#a1e3cb", "#ffe999", "#cfcfcf", "#e5ecf6", "#ffb3b3"];
const TIPOS_EXTRA = [["mano_de_obra", "Mano de obra"], ["indirecto", "Costo indirecto"], ["flete", "Flete"], ["otro", "Otro"]] as const;
let seq = 0; const nk = () => `r${++seq}`;

export function CostosView({ recetas, productos, historial, compras, reposicion, puedeEscribir }: { recetas: Receta[]; productos: Prod[]; historial: Hist[]; compras: Compra[]; reposicion: Comparacion[]; puedeEscribir: boolean }) {
  const [vista, setVista] = useState<"produccion" | "compras">("produccion");
  const [sel, setSel] = useState<string | null>(recetas[0]?.id ?? null);
  const [edit, setEdit] = useState<{ abierto: boolean; r: Receta | null }>({ abierto: false, r: null });
  const [prod, setProd] = useState<Receta | null>(null);
  const actual = recetas.find((r) => r.id === sel) ?? recetas[0] ?? null;

  return (
    <>
      <PageHeader title="Costo real de producción" subtitle="Cuánto cuesta fabricar cada producto, con los costos reales de compra"
        action={puedeEscribir && <button onClick={() => setEdit({ abierto: true, r: null })} className={btnPrimary}><Plus className="size-4" /> Nueva receta</button>} />
      <div className="self-start"><Segmented id="vista-costos" value={vista} onChange={setVista} options={[["produccion", "Producción"], ["compras", "Historial de compras"]] as const} /></div>
      {vista === "compras" ? <HistorialCompras compras={compras} reposicion={reposicion} /> : recetas.length === 0 || !actual ? (
        <Empty icon={Calculator} title="Todavía no hay recetas" text="Armá la receta de un producto: insumos, mermas y costos de mano de obra.">
          {puedeEscribir && <button onClick={() => setEdit({ abierto: true, r: null })} className={btnPrimary + " mx-auto"}>Nueva receta</button>}
        </Empty>
      ) : (
        <div className="grid grid-cols-[300px_1fr] items-start gap-4">
          <div className="space-y-2">
            {recetas.map((r, i) => {
              const margen = r.precio_venta ? ((r.precio_venta - r.costo_unitario) / r.precio_venta) * 100 : null;
              return (
                <motion.button key={r.id} onClick={() => setSel(r.id)} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05 }} whileHover={{ x: 3 }}
                  className={cn("w-full rounded-card p-4 text-left transition-colors", actual.id === r.id ? "bg-ink text-white" : "bg-wash")}>
                  <div className="flex items-center gap-2"><b className="font-semibold">{r.nombre}</b>{!r.activa && <Badge>Inactiva</Badge>}</div>
                  <div className={cn("text-xs", actual.id === r.id ? "text-white/60" : "text-ink-40")}>{r.producto}</div>
                  <div className="mt-2 flex items-end justify-between">
                    <span className="text-lg font-semibold tabular-nums">{formatARS(r.costo_unitario)}</span>
                    {margen !== null && <span className={cn("text-xs", actual.id === r.id ? "text-white/70" : "text-ink-60")}>margen {formatNum(margen, 0)}%</span>}
                  </div>
                </motion.button>
              );
            })}
          </div>
          <Detalle key={actual.id} r={actual} puedeEscribir={puedeEscribir} onEdit={() => setEdit({ abierto: true, r: actual })} onProducir={() => setProd(actual)} />
        </div>
      )}

      {vista === "produccion" && historial.length > 0 && (
        <section className="rounded-card bg-wash p-4">
          <h2 className="mb-2 font-semibold">Últimas producciones</h2>
          <table className="w-full"><thead><tr><th className={th}>Fecha</th><th className={th}>Receta</th><th className={th + " text-right"}>Cantidad</th><th className={th + " text-right"}>Costo unit.</th><th className={th + " text-right"}>Costo total</th></tr></thead>
            <tbody>{historial.map((h) => <tr key={h.id} className="border-t border-line"><td className={td}>{fechaCorta(h.fecha)}</td><td className={td}>{h.receta}</td><td className={td + " text-right tabular-nums"}>{formatNum(h.cantidad, 0)}</td><td className={td + " text-right tabular-nums"}>{formatARS(h.costo_unitario)}</td><td className={td + " text-right tabular-nums"}>{formatARS(h.costo_total)}</td></tr>)}</tbody></table>
        </section>
      )}

      <Drawer open={edit.abierto} onClose={() => setEdit((e) => ({ ...e, abierto: false }))} title={edit.r ? "Editar receta" : "Nueva receta"} subtitle={edit.r?.nombre} width={680}>
        <RecetaForm key={edit.r?.id ?? "nueva"} r={edit.r} productos={productos} onDone={() => setEdit((e) => ({ ...e, abierto: false }))} />
      </Drawer>
      <Drawer open={!!prod} onClose={() => setProd(null)} title="Producir" subtitle={prod?.producto} width={440}>
        {prod && <ProducirForm key={prod.id} r={prod} onDone={() => setProd(null)} />}
      </Drawer>
    </>
  );
}

function Detalle({ r, puedeEscribir, onEdit, onProducir }: { r: Receta; puedeEscribir: boolean; onEdit: () => void; onProducir: () => void }) {
  const partes = [
    ...r.items.map((i) => ({ label: i.nombre, value: i.cantidad * (1 + i.merma / 100) * i.costo, det: `${formatNum(i.cantidad, 2)} ${i.unidad}${i.merma ? ` + ${formatNum(i.merma, 0)}% merma` : ""} × ${formatARS(i.costo)}` })),
    ...r.extras.map((e) => ({ label: e.descripcion || (TIPOS_EXTRA.find(([k]) => k === e.tipo)?.[1] ?? e.tipo), value: e.monto, det: "Por unidad" })),
  ].filter((p) => p.value > 0).sort((a, b) => b.value - a.value);
  const total = r.costo_unitario || 1;
  const margen = r.precio_venta ? r.precio_venta - r.costo_unitario : null;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-4">
        <div className="col-span-2 rounded-card bg-ink p-5 text-white">
          <div className="text-white/60">Costo real por unidad · {r.producto}</div>
          <div className="text-5xl font-semibold leading-tight tabular-nums"><CountUp value={r.costo_unitario} prefix="$" /></div>
          <div className="mt-1 text-white/60">Insumos {formatARS(r.costo_insumos)} · Otros costos {formatARS(r.costo_adicional)}</div>
        </div>
        <Stat tone={margen === null ? "gray" : margen >= 0 ? "green" : "red"} label="Margen por unidad" value={margen === null ? "—" : formatARS(margen)}
          hint={r.precio_venta ? `Precio de venta ${formatARS(r.precio_venta)}` : "Cargá el precio de venta en Stock"} />
      </div>

      <section className="rounded-card bg-wash p-5">
        <div className="mb-3 flex items-center"><h2 className="font-semibold">Dónde se va la plata</h2>
          <span className="ml-auto flex gap-2">
            {puedeEscribir && <button onClick={onProducir} disabled={!r.activa} className={btnGhost + " h-9 bg-white"}><Factory className="size-4" /> Producir</button>}
            {puedeEscribir && <button onClick={onEdit} className={btnGhost + " h-9 bg-white"}>Editar receta</button>}
          </span></div>
        <div className="flex h-5 overflow-hidden rounded-full bg-black/5" role="img" aria-label="Composición del costo">
          {partes.map((p, i) => <motion.div key={p.label + i} initial={{ width: 0 }} animate={{ width: `${(p.value / total) * 100}%` }} transition={{ duration: 0.9, delay: 0.1 + i * 0.07, ease: [0.2, 0.8, 0.2, 1] }} style={{ background: COLORES[i % COLORES.length] }} title={p.label} />)}
        </div>
        <ul className="mt-4 space-y-1">
          {partes.map((p, i) => (
            <motion.li key={p.label + i} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 + i * 0.05 }} className="grid grid-cols-[14px_1fr_auto_64px] items-center gap-3 rounded-lg px-2 py-2 hover:bg-black/[.03]">
              <span className="size-3 rounded" style={{ background: COLORES[i % COLORES.length] }} />
              <span><b className="font-medium">{p.label}</b><span className="ml-2 text-xs text-ink-40">{p.det}</span></span>
              <span className="tabular-nums">{formatARS(p.value)}</span>
              <span className="text-right text-xs tabular-nums text-ink-40">{formatNum((p.value / total) * 100, 1)}%</span>
            </motion.li>
          ))}
        </ul>
      </section>
    </div>
  );
}

type L = { key: string; insumo_id: string; cantidad: string; merma: string };
type X = { key: string; tipo: string; descripcion: string; monto: string };

function RecetaForm({ r, productos, onDone }: { r: Receta | null; productos: Prod[]; onDone: () => void }) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const [producto, setProducto] = useState(r?.producto_id ?? "");
  const [nombre, setNombre] = useState(r?.nombre ?? "");
  const [activa, setActiva] = useState(r?.activa ?? true);
  const [items, setItems] = useState<L[]>(r?.items.length ? r.items.map((i) => ({ key: nk(), insumo_id: i.insumo_id, cantidad: String(i.cantidad), merma: String(i.merma) })) : [{ key: nk(), insumo_id: "", cantidad: "1", merma: "0" }]);
  const [extras, setExtras] = useState<X[]>((r?.extras ?? []).map((e) => ({ key: nk(), tipo: e.tipo, descripcion: e.descripcion, monto: String(e.monto) })));
  const insumos = productos.filter((p) => p.tipo !== "producto_terminado");
  const terminados = productos.filter((p) => p.tipo === "producto_terminado");

  const submit = (ev: React.FormEvent) => {
    ev.preventDefault(); setErr(null);
    start(async () => {
      const res = await guardarReceta({
        id: r?.id ?? null, producto_id: producto, nombre, activa,
        items: items.map((i) => ({ insumo_id: i.insumo_id, cantidad_por_unidad: parseNum(i.cantidad), merma_pct: parseNum(i.merma) })),
        costos: extras.map((e) => ({ tipo: e.tipo, descripcion: e.descripcion, monto_por_unidad: parseNum(e.monto) })),
      });
      if (!res.ok) setErr(res.error); else onDone();
    });
  };

  return (
    <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 space-y-4 overflow-auto px-6 pb-6">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="rp" className="mb-1 block text-xs text-ink-60">Producto terminado *</label>
            <Select id="rp" value={producto} onChange={(v) => { setProducto(v); if (!nombre) setNombre(productos.find((p) => p.id === v)?.nombre ?? ""); }} placeholder="Elegí un producto" options={terminados.map((p) => [p.id, p.nombre] as const)} />
            {terminados.length === 0 && <p className="mt-1 text-xs text-ink-40">Primero creá el producto terminado en Stock.</p>}
          </div>
          <Field label="Nombre de la receta *" value={nombre} onChange={(e) => setNombre(e.target.value)} />
        </div>
        <section>
          <div className="mb-2 flex items-center"><h3 className="font-semibold">Insumos por unidad</h3>
            <button type="button" onClick={() => setItems((x) => [...x, { key: nk(), insumo_id: "", cantidad: "1", merma: "0" }])} className={btnGhost + " ml-auto h-8 px-2"}><Plus className="size-4" /> Agregar</button></div>
          <div className="grid grid-cols-[1fr_90px_90px_32px] gap-2 px-1 text-xs text-ink-40"><span>Insumo</span><span className="text-right">Cantidad</span><span className="text-right">Merma %</span><span /></div>
          <AnimatePresence initial={false}>
            {items.map((i) => (
              <FilaAnimada key={i.key}>
              <div className="mt-1 grid grid-cols-[1fr_90px_90px_32px] items-center gap-2">
                <Select aria-label="Insumo" value={i.insumo_id} onChange={(v) => setItems((xs) => xs.map((x) => x.key === i.key ? { ...x, insumo_id: v } : x))} placeholder="Elegí un insumo" options={insumos.map((p) => [p.id, `${p.nombre} (${p.unidad})`] as const)} />
                <InputMask mascara="cantidad4" aria-label="Cantidad" value={i.cantidad} onChange={(e) => setItems((xs) => xs.map((x) => x.key === i.key ? { ...x, cantidad: e.target.value } : x))} className={inputCls + " text-right tabular-nums"} />
                <InputMask mascara="porcentaje" aria-label="Merma porcentual" value={i.merma} onChange={(e) => setItems((xs) => xs.map((x) => x.key === i.key ? { ...x, merma: e.target.value } : x))} className={inputCls + " text-right tabular-nums"} />
                {items.length > 1 ? <button type="button" aria-label="Quitar insumo" onClick={() => setItems((xs) => xs.filter((x) => x.key !== i.key))} className="grid size-8 place-items-center rounded-lg text-ink-40 transition-colors hover:bg-snow-red hover:text-[#c0392b]"><Trash2 className="size-4" /></button> : <span />}
              </div>
              </FilaAnimada>
            ))}
          </AnimatePresence>
        </section>
        <section>
          <div className="mb-2 flex items-center"><h3 className="font-semibold">Otros costos por unidad</h3>
            <button type="button" onClick={() => setExtras((x) => [...x, { key: nk(), tipo: "mano_de_obra", descripcion: "", monto: "" }])} className={btnGhost + " ml-auto h-8 px-2"}><Plus className="size-4" /> Agregar</button></div>
          {extras.length === 0 && <p className="text-ink-40">Mano de obra, costos indirectos, flete…</p>}
          <AnimatePresence initial={false}>
          {extras.map((e) => (
            <FilaAnimada key={e.key}>
            <div className="mt-1 grid grid-cols-[150px_1fr_110px_32px] items-center gap-2">
              <Select aria-label="Tipo de costo" value={e.tipo} onChange={(v) => setExtras((xs) => xs.map((x) => x.key === e.key ? { ...x, tipo: v } : x))} placeholder={null} options={TIPOS_EXTRA} />
              <input aria-label="Descripción" placeholder="Descripción" value={e.descripcion} onChange={(ev) => setExtras((xs) => xs.map((x) => x.key === e.key ? { ...x, descripcion: ev.target.value } : x))} className={inputCls} />
              <InputMask mascara="importe" aria-label="Monto por unidad" placeholder="$ / unidad" value={e.monto} onChange={(ev) => setExtras((xs) => xs.map((x) => x.key === e.key ? { ...x, monto: ev.target.value } : x))} className={inputCls + " text-right tabular-nums"} />
              <button type="button" aria-label="Quitar costo" onClick={() => setExtras((xs) => xs.filter((x) => x.key !== e.key))} className="grid size-8 place-items-center rounded-lg text-ink-40 transition-colors hover:bg-snow-red hover:text-[#c0392b]"><Trash2 className="size-4" /></button>
            </div>
            </FilaAnimada>
          ))}
          </AnimatePresence>
        </section>
        {r && <Checkbox className="items-center" checked={activa} onChange={setActiva} label="Receta activa" />}
      </div>
      <div className="flex items-center gap-3 border-t border-line px-6 py-4">
        {err && <p role="alert" className="mr-auto text-xs text-[#c0392b]">{err}</p>}
        <button type="button" onClick={onDone} className={btnGhost + " ml-auto"}>Cancelar</button>
        <button disabled={pending} className={btnPrimary}>{pending ? "Guardando…" : "Guardar receta"}</button>
      </div>
    </form>
  );
}

function ProducirForm({ r, onDone }: { r: Receta; onDone: () => void }) {
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const [cant, setCant] = useState("");
  const n = parseNum(cant);
  return (
    <form className="flex flex-1 flex-col" onSubmit={(e) => { e.preventDefault(); setErr(null); start(async () => { const res = await producir(r.id, n); if (!res.ok) setErr(res.error); else onDone(); }); }}>
      <div className="flex-1 space-y-3 px-6">
        <Field label="Unidades a producir" mascara="cantidad" value={cant} onChange={(e) => setCant(e.target.value)} autoFocus required />
        <div className="rounded-lg bg-wash p-4">
          <div className="text-xs text-ink-60">Costo total estimado</div>
          <div className="text-2xl font-semibold tabular-nums">{formatARS(Number.isFinite(n) && n > 0 ? n * r.costo_unitario : 0)}</div>
          <p className="mt-1 text-xs text-ink-40">Se descuentan los insumos del stock y se suma el producto terminado a {formatARS(r.costo_unitario)} cada uno.</p>
        </div>
      </div>
      <div className="flex items-center gap-3 border-t border-line px-6 py-4">
        {err && <p role="alert" className="mr-auto text-xs text-[#c0392b]">{err}</p>}
        <button type="button" onClick={onDone} className={btnGhost + " ml-auto"}>Cancelar</button>
        <button disabled={pending || !(n > 0)} className={btnPrimary}>{pending ? "Produciendo…" : "Registrar producción"}</button>
      </div>
    </form>
  );
}
