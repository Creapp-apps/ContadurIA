"use client";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, Check, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { cambiarEstadoPedido, guardarPedido, recibirPedido } from "@/app/(app)/pedidos/actions";
import { CountUp } from "@/components/ui/count-up";
import { inputCls } from "@/components/ui/fields";
import { Badge, btnGhost, btnPrimary } from "@/components/ui/page";
import { formatARS } from "@/lib/format";
import { parseNum } from "@/lib/num";
import type { Database } from "@/types/database";
import { cn } from "@/lib/utils";
import { ESTADOS } from "./pedidos-view";

type Pedido = Database["public"]["Tables"]["pedidos_compra"]["Row"] & {
  items: Database["public"]["Tables"]["pedido_items"]["Row"][];
  impuestos: Database["public"]["Tables"]["impuestos_pedido"]["Row"][];
};
type Prov = { id: string; nombre: string; condicion_iva: string | null; plazo_pago_dias: number | null };
type Prod = { id: string; sku: string; nombre: string; color: string | null; costo_actual: number };
type Item = { key: string; producto_id: string; codigo_proveedor: string; descripcion: string; color: string; precio: string; cantidad: string; iva: string; recuperable: boolean };
type Imp = { key: string; tipo: string; descripcion: string; monto: string; recuperable: boolean };

const PASOS = [["borrador", "Borrador"], ["confirmado", "Confirmado"], ["en_camino", "En camino"], ["recibido", "Recibido"]] as const;
const TIPOS_IMP = [["percepcion_iibb", "Percepción IIBB"], ["percepcion_iva", "Percepción IVA"], ["percepcion_ganancias", "Percepción Ganancias"], ["otro", "Otro impuesto"]] as const;
const IVAS = ["0", "10.5", "21", "27"];
let seq = 0;
const nuevaKey = () => `k${++seq}`;
const itemVacio = (): Item => ({ key: nuevaKey(), producto_id: "", codigo_proveedor: "", descripcion: "", color: "", precio: "", cantidad: "1", iva: "21", recuperable: true });

export function PedidoEditor({ pedido, proveedores, productos, puedeEscribir }: { pedido: Pedido | null; proveedores: Prov[]; productos: Prod[]; puedeEscribir: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);

  const [proveedorId, setProveedorId] = useState(pedido?.proveedor_id ?? "");
  const [fecha, setFecha] = useState(pedido?.fecha ?? "");
  const [condicion, setCondicion] = useState(pedido?.condicion_iva ?? "");
  const [envio, setEnvio] = useState(pedido ? String(Number(pedido.envio_proveedor) || "") : "");
  const [otros, setOtros] = useState(pedido ? String(Number(pedido.otros_cargos) || "") : "");
  const [obs, setObs] = useState(pedido?.observaciones ?? "");
  const [items, setItems] = useState<Item[]>(pedido?.items.length
    ? pedido.items.map((i) => ({ key: nuevaKey(), producto_id: i.producto_id ?? "", codigo_proveedor: i.codigo_proveedor ?? "", descripcion: i.descripcion, color: i.color ?? "", precio: String(Number(i.precio_unitario)), cantidad: String(Number(i.cantidad)), iva: String(Number(i.iva_alicuota)), recuperable: i.iva_recuperable }))
    : [itemVacio()]);
  const [imps, setImps] = useState<Imp[]>((pedido?.impuestos ?? []).map((i) => ({ key: nuevaKey(), tipo: i.tipo, descripcion: i.descripcion ?? "", monto: String(Number(i.monto)), recuperable: i.recuperable })));

  const estado = pedido?.estado ?? "borrador";
  const editable = puedeEscribir && (!pedido || ["borrador", "confirmado", "en_camino"].includes(estado));

  const calc = useMemo(() => {
    const filas = items.map((i) => {
      const precio = parseNum(i.precio) || 0, cant = parseNum(i.cantidad) || 0, iva = parseNum(i.iva) || 0;
      return { precio, cant, iva, sub: precio * cant, neto: i.recuperable ? precio / (1 + iva / 100) : precio };
    });
    const subtotal = filas.reduce((s, f) => s + f.sub, 0);
    const e = parseNum(envio) || 0, o = parseNum(otros) || 0;
    const impTotal = imps.reduce((s, i) => s + (parseNum(i.monto) || 0), 0);
    const noRec = imps.filter((i) => !i.recuperable).reduce((s, i) => s + (parseNum(i.monto) || 0), 0);
    const extras = e + o + noRec;
    const real = filas.map((f) => (f.cant > 0 && subtotal > 0 ? f.neto + (extras * (f.sub / subtotal)) / f.cant : f.neto));
    return { filas, subtotal, e, o, impTotal, total: subtotal + e + o + impTotal, real };
  }, [items, envio, otros, imps]);

  const setItem = (key: string, patch: Partial<Item>) => setItems((xs) => xs.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  const elegirProducto = (key: string, id: string) => {
    const p = productos.find((x) => x.id === id);
    setItem(key, p ? { producto_id: id, descripcion: p.nombre, color: p.color ?? "", codigo_proveedor: "" } : { producto_id: "" });
  };
  const elegirProveedor = (id: string) => {
    setProveedorId(id);
    const p = proveedores.find((x) => x.id === id);
    if (p?.condicion_iva) setCondicion(p.condicion_iva);
  };

  const guardar = () => {
    setError(null); setOkMsg(null);
    const nums = [...items.flatMap((i) => [i.precio, i.cantidad, i.iva]), envio, otros, ...imps.map((i) => i.monto)];
    if (nums.some((n) => Number.isNaN(parseNum(n)))) { setError("Hay un número mal escrito. Usá solo dígitos, punto o coma."); return; }
    start(async () => {
      const r = await guardarPedido({
        id: pedido?.id ?? null, proveedor_id: proveedorId, fecha, condicion_iva: condicion,
        envio_proveedor: parseNum(envio), otros_cargos: parseNum(otros), observaciones: obs,
        items: items.map((i) => ({ producto_id: i.producto_id || null, codigo_proveedor: i.codigo_proveedor, descripcion: i.descripcion, color: i.color, precio_unitario: parseNum(i.precio), cantidad: parseNum(i.cantidad), iva_alicuota: parseNum(i.iva), iva_recuperable: i.recuperable })),
        impuestos: imps.map((i) => ({ tipo: i.tipo, descripcion: i.descripcion, monto: parseNum(i.monto), recuperable: i.recuperable })),
      });
      if (!r.ok) { setError(r.error); return; }
      if (!pedido) router.push(`/pedidos/${r.id}`);
      else { setOkMsg("Cambios guardados."); router.refresh(); }
    });
  };

  const transicion = (fn: () => Promise<{ ok: boolean; error?: string }>) => {
    setError(null); setOkMsg(null);
    start(async () => { const r = await fn(); if (!r.ok) setError(r.error ?? "No se pudo completar."); else router.refresh(); });
  };

  const [label, tone] = ESTADOS[estado] ?? [estado, "gray" as const];
  const paso = PASOS.findIndex(([k]) => k === estado);
  const celda = "h-9 w-full rounded-md border border-transparent bg-white px-2 outline-none focus:border-line focus:ring-2 focus:ring-ink/20 disabled:bg-transparent";

  return (
    <>
      <div className="flex items-center gap-3">
        <Link href="/pedidos" aria-label="Volver a pedidos" className="grid size-9 place-items-center rounded-lg hover:bg-wash"><ArrowLeft className="size-4" /></Link>
        <h1 className="text-2xl font-semibold">{pedido ? `Pedido #${String(pedido.numero).padStart(5, "0")}` : "Nuevo pedido"}</h1>
        {pedido && <Badge tone={tone}>{label}</Badge>}
      </div>

      {pedido && estado !== "anulado" && (
        <div className="flex items-center gap-2" aria-label="Avance del pedido">
          {PASOS.map(([k, l], i) => (
            <div key={k} className="flex flex-1 items-center gap-2">
              <motion.span initial={false} animate={{ scale: i === paso ? 1.1 : 1 }} className={cn("grid size-6 flex-none place-items-center rounded-full text-xs", i <= paso ? "bg-ink text-white" : "bg-wash text-ink-40")}>
                {i < paso || estado === "recibido" ? <Check className="size-3.5" /> : i + 1}
              </motion.span>
              <span className={cn("text-xs", i <= paso ? "text-ink" : "text-ink-40")}>{l}</span>
              {i < PASOS.length - 1 && <span className="h-0.5 flex-1 overflow-hidden rounded bg-wash"><motion.span initial={false} animate={{ width: i < paso ? "100%" : "0%" }} transition={{ duration: 0.6 }} className="block h-full bg-ink" /></span>}
            </div>
          ))}
        </div>
      )}

      <fieldset disabled={!editable || pending} className="contents">
        <section className="grid grid-cols-[repeat(3,minmax(0,1fr))] gap-3 rounded-card bg-wash p-5">
          <div>
            <label htmlFor="proveedor" className="mb-1 block text-xs text-ink-60">Proveedor *</label>
            <select id="proveedor" value={proveedorId} onChange={(e) => elegirProveedor(e.target.value)} className={inputCls}>
              <option value="">Elegí un proveedor</option>
              {proveedores.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="fecha" className="mb-1 block text-xs text-ink-60">Fecha del pedido</label>
            <input id="fecha" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className={inputCls} />
            {!fecha && !pedido && <p className="mt-1 text-xs text-ink-40">Si la dejás vacía, se usa la de hoy.</p>}
          </div>
          <div>
            <label htmlFor="cond" className="mb-1 block text-xs text-ink-60">Condición IVA del proveedor</label>
            <select id="cond" value={condicion} onChange={(e) => setCondicion(e.target.value)} className={inputCls}>
              <option value="">Sin definir</option>
              <option value="responsable_inscripto">Responsable inscripto</option><option value="monotributo">Monotributo</option>
              <option value="exento">Exento</option><option value="consumidor_final">Consumidor final</option>
            </select>
          </div>
        </section>

        <section className="overflow-x-auto rounded-card bg-wash p-2">
          <table className="w-full min-w-[1040px]">
            <thead>
              <tr className="bg-ink text-left text-xs font-medium text-white">
                {["Cód. proveedor", "Producto", "Color", "Precio unit. final", "Cant.", "IVA %", "Subtotal", "Costo real unit.", ""].map((h, i, a) => (
                  <th key={h + i} className={cn("px-2 py-2.5 font-medium", i === 0 && "rounded-l-lg", i === a.length - 1 && "rounded-r-lg", i >= 3 && i <= 7 && "text-right")}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              <AnimatePresence initial={false}>
                {items.map((it, idx) => (
                  <motion.tr key={it.key} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 20 }} className="border-b border-line align-top">
                    <td className="p-1"><input aria-label="Código del proveedor" value={it.codigo_proveedor} onChange={(e) => setItem(it.key, { codigo_proveedor: e.target.value })} className={celda} /></td>
                    <td className="p-1" style={{ minWidth: 220 }}>
                      <select aria-label="Producto de stock" value={it.producto_id} onChange={(e) => elegirProducto(it.key, e.target.value)} className={celda}>
                        <option value="">Otro (sin stock)</option>
                        {productos.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                      </select>
                      {!it.producto_id && <input aria-label="Descripción" placeholder="Descripción" value={it.descripcion} onChange={(e) => setItem(it.key, { descripcion: e.target.value })} className={celda + " mt-1"} />}
                    </td>
                    <td className="p-1"><input aria-label="Color" value={it.color} onChange={(e) => setItem(it.key, { color: e.target.value })} className={celda} /></td>
                    <td className="p-1"><input aria-label="Precio unitario final" inputMode="decimal" value={it.precio} onChange={(e) => setItem(it.key, { precio: e.target.value })} className={celda + " text-right tabular-nums"} /></td>
                    <td className="p-1" style={{ width: 84 }}><input aria-label="Cantidad" inputMode="decimal" value={it.cantidad} onChange={(e) => setItem(it.key, { cantidad: e.target.value })} className={celda + " text-right tabular-nums"} /></td>
                    <td className="p-1" style={{ width: 118 }}>
                      <select aria-label="Alícuota de IVA" value={it.iva} onChange={(e) => setItem(it.key, { iva: e.target.value })} className={celda + " text-right"}>
                        {IVAS.map((v) => <option key={v} value={v}>{v.replace(".", ",")}%</option>)}
                      </select>
                      <label className="flex items-center justify-end gap-1 px-2 text-[11px] text-ink-40"><input type="checkbox" checked={it.recuperable} onChange={(e) => setItem(it.key, { recuperable: e.target.checked })} /> recuperable</label>
                    </td>
                    <td className="px-2 py-2.5 text-right tabular-nums">{formatARS(calc.filas[idx].sub)}</td>
                    <td className="px-2 py-2.5 text-right tabular-nums text-ink-60">{formatARS(calc.real[idx])}</td>
                    <td className="p-1 text-right">
                      {items.length > 1 && editable && <button type="button" aria-label="Quitar ítem" onClick={() => setItems((xs) => xs.filter((x) => x.key !== it.key))} className="grid size-8 place-items-center rounded-lg text-ink-40 hover:bg-black/5 hover:text-ink"><Trash2 className="size-4" /></button>}
                    </td>
                  </motion.tr>
                ))}
              </AnimatePresence>
            </tbody>
          </table>
          {editable && <button type="button" onClick={() => setItems((xs) => [...xs, itemVacio()])} className={btnGhost + " mt-1 h-9"}><Plus className="size-4" /> Agregar ítem</button>}
        </section>

        <div className="grid grid-cols-[1fr_380px] items-start gap-4">
          <div className="space-y-4">
            <section className="rounded-card bg-wash p-5">
              <div className="mb-3 flex items-center">
                <h2 className="font-semibold">Impuestos adicionales</h2>
                <span className="ml-3 text-xs text-ink-40">Percepciones que no están dentro del precio</span>
                {editable && <button type="button" onClick={() => setImps((x) => [...x, { key: nuevaKey(), tipo: "percepcion_iibb", descripcion: "", monto: "", recuperable: false }])} className={btnGhost + " ml-auto h-8 px-2"}><Plus className="size-4" /> Agregar</button>}
              </div>
              {imps.length === 0 && <p className="text-ink-40">Sin impuestos adicionales.</p>}
              {imps.map((im) => (
                <motion.div key={im.key} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="mb-2 grid grid-cols-[1.3fr_1fr_auto_auto] items-center gap-2">
                  <select aria-label="Tipo de impuesto" value={im.tipo} onChange={(e) => setImps((xs) => xs.map((x) => x.key === im.key ? { ...x, tipo: e.target.value } : x))} className={inputCls}>
                    {TIPOS_IMP.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                  <input aria-label="Monto" inputMode="decimal" placeholder="Monto" value={im.monto} onChange={(e) => setImps((xs) => xs.map((x) => x.key === im.key ? { ...x, monto: e.target.value } : x))} className={inputCls + " text-right tabular-nums"} />
                  <label className="flex items-center gap-1 whitespace-nowrap text-xs text-ink-60"><input type="checkbox" checked={im.recuperable} onChange={(e) => setImps((xs) => xs.map((x) => x.key === im.key ? { ...x, recuperable: e.target.checked } : x))} /> recuperable</label>
                  {editable && <button type="button" aria-label="Quitar impuesto" onClick={() => setImps((xs) => xs.filter((x) => x.key !== im.key))} className="grid size-8 place-items-center rounded-lg text-ink-40 hover:bg-black/5"><Trash2 className="size-4" /></button>}
                </motion.div>
              ))}
            </section>
            <section className="rounded-card bg-wash p-5">
              <label htmlFor="obs" className="mb-1 block font-semibold">Observaciones, condición de pago, disponibilidad y plazo de despacho</label>
              <textarea id="obs" rows={3} value={obs} onChange={(e) => setObs(e.target.value)} className={inputCls + " h-auto py-2"} />
            </section>
          </div>

          <section className="rounded-card bg-wash p-5">
            <dl className="space-y-2">
              <div className="flex justify-between"><dt>Total mercadería</dt><dd className="tabular-nums">{formatARS(calc.subtotal)}</dd></div>
              <div className="flex items-center justify-between gap-3"><dt>Envío informado por proveedor</dt>
                <dd><input aria-label="Envío" inputMode="decimal" value={envio} onChange={(e) => setEnvio(e.target.value)} placeholder="0" className={inputCls + " h-8 w-32 text-right tabular-nums"} /></dd></div>
              <div className="flex items-center justify-between gap-3"><dt>Otros cargos (si corresponde)</dt>
                <dd><input aria-label="Otros cargos" inputMode="decimal" value={otros} onChange={(e) => setOtros(e.target.value)} placeholder="0" className={inputCls + " h-8 w-32 text-right tabular-nums"} /></dd></div>
              <div className="flex justify-between"><dt>Impuestos adicionales</dt><dd className="tabular-nums">{formatARS(calc.impTotal)}</dd></div>
            </dl>
            <div className="mt-3 flex items-center justify-between rounded-lg bg-ink px-4 py-3 text-white">
              <span className="text-xs font-semibold tracking-wide">TOTAL DEL PEDIDO</span>
              <span className="rounded bg-snow-green px-3 py-1 text-lg font-semibold text-ink"><CountUp value={calc.total} prefix="$" /></span>
            </div>
            <p className="mt-3 text-xs text-ink-40">El costo real de cada ítem suma el envío, los otros cargos y los impuestos no recuperables, repartidos según su peso.</p>
          </section>
        </div>
      </fieldset>

      <div className="sticky bottom-0 -mx-6 flex items-center gap-3 border-t border-line bg-white px-6 py-4">
        <AnimatePresence mode="wait">
          {error && <motion.p key="e" role="alert" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="text-sm text-[#c0392b]">{error}</motion.p>}
          {okMsg && !error && <motion.p key="o" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="text-sm text-ink-60">{okMsg}</motion.p>}
        </AnimatePresence>
        <div className="ml-auto flex gap-2">
          {pedido && puedeEscribir && estado === "borrador" && <button className={btnPrimary} disabled={pending} onClick={() => transicion(() => cambiarEstadoPedido(pedido.id, "confirmado"))}>Confirmar pedido</button>}
          {pedido && puedeEscribir && estado === "confirmado" && <button className={btnPrimary} disabled={pending} onClick={() => transicion(() => cambiarEstadoPedido(pedido.id, "en_camino"))}>Marcar en camino</button>}
          {pedido && puedeEscribir && ["confirmado", "en_camino"].includes(estado) && <button className={btnPrimary} disabled={pending} onClick={() => transicion(() => recibirPedido(pedido.id))}>Recibir y cargar stock</button>}
          {pedido && puedeEscribir && ["borrador", "confirmado", "en_camino"].includes(estado) && <button className={btnGhost} disabled={pending} onClick={() => { if (confirm("¿Anular este pedido? También se anulan sus pagos pendientes.")) transicion(() => cambiarEstadoPedido(pedido.id, "anulado")); }}>Anular</button>}
          {editable && <button className={pedido ? btnGhost + " bg-wash" : btnPrimary} disabled={pending} onClick={guardar}>{pending ? "Guardando…" : pedido ? "Guardar cambios" : "Guardar borrador"}</button>}
        </div>
      </div>
    </>
  );
}
