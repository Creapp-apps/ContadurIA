"use client";
import { aplicarFavor } from "@/app/(app)/cuentas/actions";
import { favorDe, type Lote } from "@/lib/saldo-favor";
import { faltaMinimo } from "@/lib/reposicion-minimos";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, Ban, Check, FileText, Plus, Trash2, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { cambiarEstadoPedido, despacharPedido, guardarPedido } from "@/app/(app)/pedidos/actions";
import { listarPrecios, type Precio } from "@/app/(app)/proveedores/archivos-actions";
import { Despacho } from "@/components/pedidos/despacho";
import { Checkbox } from "@/components/ui/checkbox";
import { CountUp } from "@/components/ui/count-up";
import { DatePicker } from "@/components/ui/date-picker";
import { FilaAnimada } from "@/components/ui/fila-animada";
import { InputMask } from "@/components/ui/input-mask";
import { Select } from "@/components/ui/select";
import { inputCls } from "@/components/ui/fields";
import { Badge, btnGhost, btnPrimary } from "@/components/ui/page";
import { CONDICIONES_SIN_DISCRIMINAR } from "@/lib/campos";
import { sinFacturaLegal } from "@/lib/facturas";
import { confirmar } from "@/lib/confirmar";
import { fechaCorta, formatARS } from "@/lib/format";
import { conIva, estadoIva, precioFinal, REGLA_SIN_DATOS, sinIva, type ReglaIva } from "@/lib/iva";
import { formatPesos } from "@/lib/pesos";
import { parseNum } from "@/lib/num";
import { formatUsd, useCotizacionDe } from "@/lib/use-dolar";
import { nombreDolar, reglaDolar } from "@/lib/regla-dolar";
import type { Database } from "@/types/database";
import { cn } from "@/lib/utils";
import { ESTADOS } from "./pedidos-view";
import { EnviarOrden } from "./enviar-orden";
import { HistorialPedido } from "./historial-pedido";
import type { Suceso } from "@/lib/historial";
import { lanzar } from "@/components/shell/proyectil";
import { Recepcion, ResumenRecepcion } from "./recepcion";
import { Drawer } from "@/components/ui/drawer";
import { CorregirProveedor } from "./corregir-proveedor";
import { otrosQueVenden, type Vende } from "@/lib/quien-vende";

type Pedido = Database["public"]["Tables"]["pedidos_compra"]["Row"] & {
  items: Database["public"]["Tables"]["pedido_items"]["Row"][];
  impuestos: Database["public"]["Tables"]["impuestos_pedido"]["Row"][];
};
type Prov = { id: string; nombre: string; cotiza_usd: boolean; dolar_tipo: string; dolar_acordado: number | null; condicion_iva: string | null; emite: string | null; descuentos: string | null; plazo_pago_dias: number | null; compra_minima: number | null; regla: ReglaIva };
type Prod = { id: string; sku: string; nombre: string; color: string | null; costo_actual: number };
type Item = { key: string; lista_id: string; producto_id: string; codigo_proveedor: string; descripcion: string; color: string; precio: string; cantidad: string; iva: string; bruto?: number };
type Imp = { key: string; tipo: string; descripcion: string; monto: string; recuperable: boolean };

const PASOS = [["borrador", "En proceso"], ["en_camino", "En camino"], ["recibido", "Recibido"]] as const;
const TIPOS_IMP = [["percepcion_iibb", "Percepción IIBB"], ["percepcion_iva", "Percepción IVA"], ["percepcion_ganancias", "Percepción Ganancias"], ["otro", "Otro impuesto"]] as const;
const IVAS = ["0", "10.5", "21", "27"];
let seq = 0;
const nuevaKey = () => `k${++seq}`;
const itemVacio = (iva = "21"): Item => ({ key: nuevaKey(), lista_id: "", producto_id: "", codigo_proveedor: "", descripcion: "", color: "", precio: "", cantidad: "1", iva });

export function PedidoEditor({ pedido, proveedores, productos, puedeEscribir, esAdmin, pagado = false, vende, historial, saldos }: { saldos: Lote[]; esAdmin: boolean; pagado?: boolean; vende: Vende[]; pedido: Pedido | null; proveedores: Prov[]; productos: Prod[]; puedeEscribir: boolean; historial?: Suceso[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);
  const [recibiendo, setRecibiendo] = useState(false);
  const [corrigiendo, setCorrigiendo] = useState(false);
  const [despachando, setDespachando] = useState(false);

  const [proveedorId, setProveedorId] = useState(pedido?.proveedor_id ?? "");
  const [usarFavor, setUsarFavor] = useState(false);
  const favor = pedido ? 0 : favorDe(saldos, proveedorId);
  const [fecha, setFecha] = useState(pedido?.fecha ?? "");
  const [condicion, setCondicion] = useState(pedido?.condicion_iva ?? "");
  const [envio, setEnvio] = useState(pedido ? String(Number(pedido.envio_proveedor) || "") : "");
  const [otros, setOtros] = useState(pedido ? String(Number(pedido.otros_cargos) || "") : "");
  const [obs, setObs] = useState(pedido?.observaciones ?? "");
  const [items, setItems] = useState<Item[]>(pedido?.items.length
    ? pedido.items.map((i) => {
        const bruto = Number(pedido.moneda === "USD" ? i.precio_usd : i.precio_unitario);
        const precio = CONDICIONES_SIN_DISCRIMINAR.includes(pedido.condicion_iva ?? "") ? bruto : sinIva(bruto, Number(i.iva_alicuota));
        return { key: nuevaKey(), lista_id: "", producto_id: i.producto_id ?? "", codigo_proveedor: i.codigo_proveedor ?? "", descripcion: i.descripcion, color: i.color ?? "", precio: String(precio).replace(".", ","), cantidad: String(Number(i.cantidad)), iva: String(Number(i.iva_alicuota)), bruto };
      })
    : [itemVacio()]);
  const [imps, setImps] = useState<Imp[]>((pedido?.impuestos ?? []).map((i) => ({ key: nuevaKey(), tipo: i.tipo, descripcion: i.descripcion ?? "", monto: String(Number(i.monto)), recuperable: i.recuperable })));

  const estado = pedido?.estado ?? "borrador";
  // En dólares, los precios de cada ítem se cargan en US$ y los pesos son una estimación al blue del día.
  const enDolares = pedido && pedido.proveedor_id === proveedorId ? pedido.moneda === "USD" : !!proveedores.find((p) => p.id === proveedorId)?.cotiza_usd;
  const regDolar = reglaDolar(proveedores.find((p) => p.id === proveedorId));
  const hoyDolar = useCotizacionDe()(regDolar);
  const cotizacion = !enDolares ? null : (estado === "recibido" || estado === "anulado" ? null : hoyDolar) ?? (Number(pedido?.cotizacion) || null);
  const factor = enDolares ? cotizacion ?? 0 : 1;
  const enPesos = (usd: number) => Math.round(usd * factor * 100) / 100;
  const editable = puedeEscribir && (!pedido || ["borrador", "confirmado", "en_camino"].includes(estado));

  // Monotributo, exento y consumidor final no dan crédito fiscal: el IVA nunca es recuperable.
  const sinCredito = CONDICIONES_SIN_DISCRIMINAR.includes(condicion);
  // Se calcula solo: el contador no lo toca, así no hay forma de desactivarlo por error.
  const recup = () => !sinCredito;

  // Lo que se guarda lleva IVA. Sin crédito fiscal el precio cargado ya es el final: no se le suma nada.
  const aGuardar = (precio: number, iva: number, bruto?: number) => (sinCredito ? precio : bruto != null && sinIva(bruto, iva) === precio ? bruto : conIva(precio, iva));

  const calc = useMemo(() => {
    const filas = items.map((i) => {
      const precio = parseNum(i.precio) || 0, cant = parseNum(i.cantidad) || 0, iva = parseNum(i.iva) || 0;
      const propio = Math.round(precio * cant * 100) / 100;
      return { iva, propio, sub: enPesos(propio), bruto: Math.round(enPesos(aGuardar(precio, iva, i.bruto)) * cant * 100) / 100 };
    });
    const subtotal = filas.reduce((s, f) => s + f.sub, 0);
    const bruto = filas.reduce((s, f) => s + f.bruto, 0);
    const e = parseNum(envio) || 0, o = parseNum(otros) || 0;
    const impTotal = imps.reduce((s, i) => s + (parseNum(i.monto) || 0), 0);
    // IVA que se suma a la mercadería (o, sin crédito fiscal, el contenido en el precio), por alícuota.
    const porAlicuota = new Map<number, number>();
    for (const f of filas) { const iva = sinCredito ? f.bruto - f.bruto / (1 + f.iva / 100) : f.bruto - f.sub; if (iva > 0.004) porAlicuota.set(f.iva, (porAlicuota.get(f.iva) ?? 0) + iva); }
    const ivaTotal = [...porAlicuota.values()].reduce((s, v) => s + v, 0);
    return { filas, subtotal, bruto, e, o, impTotal, total: bruto + e + o + impTotal, ivaTotal, netoTotal: bruto - ivaTotal, porAlicuota: [...porAlicuota.entries()].sort((a, b) => a[0] - b[0]) };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- aGuardar y enPesos dependen solo de sinCredito y factor
  }, [items, envio, otros, imps, sinCredito, factor]);

  const minimo = Number(proveedores.find((p) => p.id === proveedorId)?.compra_minima) || 0;
  const falta = faltaMinimo(minimo, calc.subtotal);

  const setItem = (key: string, patch: Partial<Item>) => setItems((xs) => xs.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  // Lista de precios del proveedor elegido (se carga sola y se guarda para no volver a pedirla).
  const [listas, setListas] = useState<Record<string, Precio[]>>({});
  useEffect(() => {
    if (!proveedorId) return;
    let vivo = true;
    void listarPrecios(proveedorId).then((d) => vivo && setListas((l) => (l[proveedorId] ? l : { ...l, [proveedorId]: d })));
    return () => { vivo = false; };
  }, [proveedorId]);
  const lista = listas[proveedorId] ?? [];
  const regla = proveedores.find((p) => p.id === proveedorId)?.regla ?? REGLA_SIN_DATOS;
  // Aclara de dónde salió el precio de los ítems elegidos de la lista.
  const avisosIva = items.flatMap((it) => {
    const l = lista.find((x) => x.id === it.lista_id);
    if (!l) return [];
    const { incluido, alicuota } = estadoIva(l, regla);
    if (incluido == null) return [`${l.producto}: la lista no dice si incluye IVA; se toma sin IVA. Confirmalo en la ficha del proveedor.`];
    const ver = enDolares ? formatUsd : formatPesos;
    return incluido && !sinCredito ? [`${l.producto}: la lista trae ${ver(Number(l.precio))} con IVA; sin IVA son ${ver(sinIva(Number(l.precio), alicuota))}.`] : [];
  });
  // Producto escrito a mano que este proveedor no vende, pero otro sí.
  const avisoProveedor = (it: Item) => {
    if (!editable || !proveedorId || it.lista_id || !it.descripcion.trim()) return null;
    const otros = otrosQueVenden(it.descripcion, proveedorId, vende, pedido?.id);
    const nombres = otros.flatMap((o) => {
      const p = proveedores.find((x) => x.id === o.proveedorId);
      return p ? [`${p.nombre}${o.fecha ? ` (último pedido ${fechaCorta(o.fecha)})` : " (en su lista)"}`] : [];
    });
    if (!nombres.length) return null;
    const elegido = proveedores.find((x) => x.id === proveedorId)?.nombre ?? "Este proveedor";
    return `${elegido} no tiene cargado “${it.descripcion.trim()}”. Lo venden: ${nombres.slice(0, 2).join(", ")}${nombres.length > 2 ? ` y ${nombres.length - 2} más` : ""}. ¿Es el proveedor correcto?`;
  };
  // "Color" es una variable opcional: solo se pide si el producto elegido la tiene (o si un ítem ya guardado trae color).
  const coloresDe = (it: Item) => lista.find((l) => l.id === it.lista_id)?.colores ?? [];
  const mostrarColor = items.some((it) => coloresDe(it).length > 0 || (!it.lista_id && it.color !== ""));
  const cargandoLista = !!proveedorId && !listas[proveedorId];

  const elegirProducto = (key: string, id: string) => {
    const l = lista.find((x) => x.id === id);
    if (!l) { setItem(key, { lista_id: "", producto_id: "" }); return; }
    // Si el producto coincide exactamente con uno de stock, se vincula para que la recepción sume stock.
    const stock = productos.find((x) => x.nombre.trim().toLowerCase() === l.producto.trim().toLowerCase());
    // Se muestra sin IVA; el IVA se suma en el total. Si la lista ya lo trae, se le descuenta.
    const { incluido, alicuota } = estadoIva(l, regla);
    const precio = sinCredito ? precioFinal(l, regla) : incluido ? sinIva(Number(l.precio), alicuota) : Number(l.precio);
    setItem(key, { lista_id: id, producto_id: stock?.id ?? "", descripcion: l.producto, color: "", codigo_proveedor: l.codigo ?? "", precio: String(precio).replace(".", ","), iva: String(alicuota), bruto: precioFinal(l, regla) });
  };
  const ivaDe = (id: string) => String(proveedores.find((p) => p.id === id)?.regla.alicuota ?? 21);
  const elegirProveedor = async (id: string) => {
    if (id === proveedorId) return;
    // Lo elegido de la lista es del proveedor anterior (nombre y precio): no puede pasar al nuevo.
    if (items.some((i) => i.lista_id)) {
      if (!(await confirmar({ titulo: "¿Cambiar de proveedor?", mensaje: "Se quitan los ítems elegidos de la lista de precios anterior. Los escritos a mano quedan.", confirmar: "Cambiar proveedor" }))) return;
      setItems((xs) => { const aMano = xs.filter((x) => !x.lista_id); return aMano.length ? aMano : [itemVacio(ivaDe(id))]; });
    }
    setProveedorId(id);
    const p = proveedores.find((x) => x.id === id);
    if (!!p?.cotiza_usd !== enDolares) setItems((xs) => xs.map((x) => ({ ...x, precio: "", bruto: undefined })));
    if (sinFacturaLegal(p?.emite ?? null)) setCondicion("sin_factura");
    else if (p?.condicion_iva) setCondicion(p.condicion_iva);
    // Sin condición cargada no se arrastra la del proveedor anterior.
    else setCondicion("");
    // Los renglones escritos a mano toman la alícuota de este proveedor, salvo que la hayan cambiado.
    const antes = ivaDe(proveedorId), ahora = ivaDe(id);
    setItems((xs) => xs.map((x) => (!x.lista_id && x.iva === antes ? { ...x, iva: ahora } : x)));
  };

  // Recién creado: primero se ofrece mandarlo al proveedor; al cerrar, sigue el recorrido de siempre.
  const [enviar, setEnviar] = useState<string | null>(null);
  const seguir = async () => {
    setEnviar(null);
    await lanzar("/pipeline", [...document.querySelectorAll<HTMLElement>("[data-item-pedido]")]);
    router.push("/pedidos");
  };

  const guardar = () => {
    setError(null); setOkMsg(null);
    if (enDolares && !cotizacion) { setError("No pudimos leer la cotización del dólar. Probá de nuevo en un momento."); return; }
    const nums = [...items.flatMap((i) => [i.precio, i.cantidad, i.iva]), envio, otros, ...imps.map((i) => i.monto)];
    if (nums.some((n) => Number.isNaN(parseNum(n)))) { setError("Hay un número mal escrito. Usá solo dígitos, punto o coma."); return; }
    start(async () => {
      // Última oportunidad de ver un proveedor equivocado antes de que el pedido salga.
      const dudas = items.flatMap((i) => avisoProveedor(i) ?? []);
      if (dudas.length && !(await confirmar({ titulo: "Revisá el proveedor antes de guardar", mensaje: dudas.join(" "), confirmar: "Guardar igual", peligro: true }))) return;
      const r = await guardarPedido({
        id: pedido?.id ?? null, proveedor_id: proveedorId, fecha, condicion_iva: condicion,
        envio_proveedor: parseNum(envio), otros_cargos: parseNum(otros), observaciones: obs,
        moneda: enDolares ? "USD" : "ARS", cotizacion,
        items: items.map((i) => ({ producto_id: i.producto_id || null, codigo_proveedor: i.codigo_proveedor, descripcion: i.descripcion, color: i.color, precio_unitario: enPesos(aGuardar(parseNum(i.precio), parseNum(i.iva), i.bruto)), precio_usd: enDolares ? aGuardar(parseNum(i.precio), parseNum(i.iva), i.bruto) : null, cantidad: parseNum(i.cantidad), iva_alicuota: parseNum(i.iva), iva_recuperable: recup() })),
        impuestos: imps.map((i) => ({ tipo: i.tipo, descripcion: i.descripcion, monto: parseNum(i.monto), recuperable: i.recuperable })),
      });
      if (!r.ok) { setError(r.error); return; }
      if (!pedido) {
        if (usarFavor && favor > 0 && !enDolares && r.id) {
          const usado = await aplicarFavor(proveedorId, r.id);
          if (!usado.ok) await confirmar({ titulo: "El pedido se creó, pero no se descontó el saldo", mensaje: `${usado.error} Podés descontarlo desde Cuentas corrientes → Saldos.`, confirmar: "Entendido" });
        }
        setEnviar(r.id ?? null);
        if (!r.id) await seguir();
      }
      else { setOkMsg("Cambios guardados."); router.refresh(); }
    });
  };

  const transicion = (fn: () => Promise<{ ok: boolean; error?: string }>) => {
    setError(null); setOkMsg(null);
    start(async () => { const r = await fn(); if (!r.ok) setError(r.error ?? "No se pudo completar."); else router.refresh(); });
  };


  const [label, tone] = ESTADOS[estado] ?? [estado, "gray" as const];
  const paso = PASOS.findIndex(([k]) => k === (estado === "confirmado" ? "borrador" : estado));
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

      {pedido && estado === "recibido" && <ResumenRecepcion pedido={pedido} items={pedido.items} />}

      <fieldset disabled={!editable || pending} className="contents">
        <section className="grid grid-cols-[repeat(3,minmax(0,1fr))] gap-3 rounded-card bg-wash p-5">
          <div>
            <label htmlFor="proveedor" className="mb-1 block text-xs text-ink-60">Proveedor *</label>
            <Select id="proveedor" value={proveedorId} onChange={elegirProveedor} placeholder="Elegí un proveedor" options={proveedores.map((p) => [p.id, p.nombre] as const)} />
          </div>
          <div>
            <label htmlFor="fecha" className="mb-1 block text-xs text-ink-60">Fecha del pedido</label>
            <DatePicker id="fecha" value={fecha} onChange={setFecha} />
            {!fecha && !pedido && <p className="mt-1 text-xs text-ink-40">Si la dejás vacía, se usa la de hoy.</p>}
          </div>
          <div>
            <label htmlFor="cond" className="mb-1 block text-xs text-ink-60">Condición IVA del proveedor</label>
            <Select id="cond" value={condicion} onChange={setCondicion} disabled={condicion === "sin_factura"} options={[...(condicion === "sin_factura" ? [["sin_factura", "Sin definir (sin factura válida)"] as const] : []), ["responsable_inscripto", "Responsable inscripto"], ["monotributo", "Monotributo"], ["exento", "Exento"], ["consumidor_final", "Consumidor final"]]} />
            {proveedorId && !sinCredito && regla.incluidoPorDefecto != null && <p className="mt-1 text-xs text-ink-40">Su lista viene {regla.incluidoPorDefecto ? "con IVA incluido" : "sin IVA"}.</p>}
          </div>
        </section>

        {editable && falta > 0 && (
          <motion.div key={`minimo-${proveedorId}`} role="alert" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="shrink-0 rounded-2xl border border-[#d97706] bg-[#fef3c7] p-3 text-sm text-[#92400e]">
            <p><b className="font-semibold">Faltan <span className="tabular-nums">{formatARS(falta)}</span> para el mínimo de compra</b> de este proveedor, que es de <span className="tabular-nums">{formatARS(minimo)}</span>.</p>
            <p className="mt-1">Se compara con la mercadería{sinCredito ? "" : " sin IVA"}, sin envío ni otros cargos: <span className="tabular-nums">{formatARS(calc.subtotal)}</span>{!sinCredito && calc.bruto >= minimo && <> (con IVA son <span className="tabular-nums">{formatARS(calc.bruto)}</span>: si su mínimo es con IVA, ya llegás)</>}. Podés guardar igual.</p>
          </motion.div>
        )}

        {favor > 0 && (
          <motion.div key={proveedorId} role="alert" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="shrink-0 space-y-2 rounded-2xl border border-[#2563eb]/50 bg-[#e5ecf6] p-3 text-sm">
            <p>Tenés <b className="tabular-nums">{formatARS(favor)}</b> a favor con este proveedor.</p>
            {enDolares ? <p className="text-ink-60">No se descuenta de compras en dólares.</p>
              : <Checkbox className="items-center gap-2" checked={usarFavor} onChange={setUsarFavor} label="Descontarlo de este pedido" />}
          </motion.div>
        )}

        {editable && proveedores.find((p) => p.id === proveedorId)?.descuentos && (
          <div role="alert" className="shrink-0 rounded-2xl border border-[#c2410c]/40 bg-snow-yellow p-3 text-sm">
            <b className="font-semibold">Este proveedor hace descuentos escalonados. Un administrador tiene que aplicarlos a mano en los precios.</b>
            <p className="mt-1 whitespace-pre-line">{proveedores.find((p) => p.id === proveedorId)?.descuentos}</p>
          </div>
        )}

        <section className="shrink-0 overflow-x-auto rounded-card bg-wash p-2">
          <table className="w-full table-fixed" style={{ minWidth: mostrarColor ? 980 : 820 }}>
            {/* Anchos fijos: al escribir, los importes cambian de largo pero ninguna columna se mueve. */}
            <colgroup>
              <col style={{ width: 130 }} /><col />{mostrarColor && <col style={{ width: 170 }} />}
              <col style={{ width: 140 }} /><col style={{ width: 88 }} /><col style={{ width: 124 }} /><col style={{ width: 132 }} /><col style={{ width: 48 }} />
            </colgroup>
            <thead>
              <tr className="bg-ink text-left text-xs font-medium text-white">
                {[["Cód. producto", false], ["Producto", false], ...(mostrarColor ? [["Color", false]] : []), [enDolares ? "Precio unit. US$" : "Precio unitario", true], ["Cant.", true], ["IVA %", true], ["Subtotal", true], ["", false]].map(([h, der], i, a) => (
                  <th key={String(h) + i} className={cn("px-2 py-2.5 font-medium", i === 0 && "rounded-l-lg", i === a.length - 1 && "rounded-r-lg", der && "text-right")}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              <AnimatePresence initial={false}>
                {items.map((it, idx) => (
                  <motion.tr key={it.key} data-item-pedido={`${it.cantidad} × ${it.descripcion}`} layout="position" initial={{ opacity: 0, x: -36, scale: 0.97 }} animate={{ opacity: 1, x: 0, scale: 1, transition: { type: "spring", stiffness: 420, damping: 20 } }} exit={{ opacity: 0, x: 110, scale: 0.95, transition: { duration: 0.3, ease: [0.4, 0, 0.9, 0.5] } }} className="border-b border-line align-top">
                    <td className="p-1"><input aria-label="Código del producto" placeholder="-" value={it.codigo_proveedor} onChange={(e) => setItem(it.key, { codigo_proveedor: e.target.value })} className={celda} /></td>
                    <td className="p-1">
                      <Select aria-label="Producto de la lista del proveedor" value={it.lista_id} onChange={(v) => elegirProducto(it.key, v)}
                        placeholder={!proveedorId ? "Elegí primero un proveedor" : cargandoLista ? "Cargando lista…" : lista.length ? "Otro (escribir a mano)" : "Sin lista de precios (escribir a mano)"}
                        options={lista.map((l) => [l.id, `${l.codigo ? l.codigo + " · " : ""}${l.producto}`] as const)} className={celda} />
                      {!it.lista_id && <input aria-label="Descripción" placeholder="Descripción" value={it.descripcion} onChange={(e) => setItem(it.key, { descripcion: e.target.value })} className={celda + " mt-1"} />}
                      {avisoProveedor(it) && <p role="status" className="mt-1 flex gap-1.5 rounded-md bg-snow-yellow px-2 py-1.5 text-xs"><TriangleAlert className="size-3.5 flex-none" />{avisoProveedor(it)}</p>}
                    </td>
                    {mostrarColor && (
                      <td className="p-1">
                        {coloresDe(it).length > 0
                          ? <Select aria-label="Color" value={it.color} onChange={(v) => setItem(it.key, { color: v })} placeholder="Elegí el color" options={coloresDe(it).map((c) => [c, c] as const)} className={celda} />
                          : !it.lista_id && it.color !== ""
                            ? <input aria-label="Color" value={it.color} onChange={(e) => setItem(it.key, { color: e.target.value })} className={celda} />
                            : <span className="block px-2 text-ink-40">-</span>}
                      </td>
                    )}
                    <td className="p-1"><InputMask mascara="importe" aria-label="Precio unitario" value={it.precio} onChange={(e) => setItem(it.key, { precio: e.target.value })} className={celda + " text-right tabular-nums"} /></td>
                    <td className="p-1"><InputMask mascara="cantidad" aria-label="Cantidad" value={it.cantidad} onChange={(e) => setItem(it.key, { cantidad: e.target.value })} className={celda + " text-right tabular-nums"} /></td>
                    <td className="p-1">
                      <Select aria-label="Alícuota de IVA" value={it.iva} onChange={(v) => setItem(it.key, { iva: v })} placeholder={null} right options={IVAS.map((v) => [v, `${v.replace(".", ",")}%`] as const)} className={celda} />
                    </td>
                    <td className="truncate px-2 py-2.5 text-right tabular-nums">{enDolares ? formatUsd(calc.filas[idx].propio) : formatARS(calc.filas[idx].sub)}</td>
                    <td className="p-1 text-right">
                      {items.length > 1 && editable && <button type="button" aria-label="Quitar ítem" onClick={() => setItems((xs) => xs.filter((x) => x.key !== it.key))} className="grid size-8 place-items-center rounded-lg text-ink-40 hover:bg-black/5 hover:text-ink"><Trash2 className="size-4" /></button>}
                    </td>
                  </motion.tr>
                ))}
              </AnimatePresence>
            </tbody>
          </table>
          {avisosIva.length > 0 && <ul className="mt-2 space-y-0.5 text-xs text-ink-60">{avisosIva.map((a, i) => <li key={i}>{a}</li>)}</ul>}
          {editable && <button type="button" onClick={() => setItems((xs) => [...xs, itemVacio(ivaDe(proveedorId))])} className={btnGhost + " mt-1 h-9"}><Plus className="size-4" /> Agregar ítem</button>}
        </section>

        <div className="grid grid-cols-[1fr_380px] items-start gap-4">
          <div className="space-y-4">
            <section className="rounded-card bg-wash p-5">
              <div className="mb-3 flex items-center">
                <h2 className="font-semibold">Impuestos adicionales</h2>
                <span className="ml-3 text-xs text-ink-40">Percepciones que no están dentro del precio</span>
                {editable && <button type="button" onClick={() => setImps((x) => [...x, { key: nuevaKey(), tipo: "percepcion_iibb", descripcion: "", monto: "", recuperable: true }])} className={btnGhost + " ml-auto h-8 px-2"}><Plus className="size-4" /> Agregar</button>}
              </div>
              {imps.length === 0 && <p className="text-ink-40">Sin impuestos adicionales.</p>}
              <AnimatePresence initial={false}>
              {imps.map((im) => (
                <FilaAnimada key={im.key}>
                <div className="mb-2 grid grid-cols-[1.3fr_1fr_auto_auto] items-center gap-2">
                  <Select aria-label="Tipo de impuesto" value={im.tipo} onChange={(v) => setImps((xs) => xs.map((x) => x.key === im.key ? { ...x, tipo: v } : x))} placeholder={null} options={TIPOS_IMP} />
                  <InputMask mascara="importe" aria-label="Monto" placeholder="Monto" value={im.monto} onChange={(e) => setImps((xs) => xs.map((x) => x.key === im.key ? { ...x, monto: e.target.value } : x))} className={inputCls + " text-right tabular-nums"} />
                  <Checkbox className="items-center gap-1.5 whitespace-nowrap text-xs text-ink-60" checked={im.recuperable} onChange={(v) => setImps((xs) => xs.map((x) => x.key === im.key ? { ...x, recuperable: v } : x))} label="recuperable" />
                  {editable && <button type="button" aria-label="Quitar impuesto" onClick={() => setImps((xs) => xs.filter((x) => x.key !== im.key))} className="grid size-8 place-items-center rounded-lg text-ink-40 transition-colors hover:bg-snow-red hover:text-[#c0392b]"><Trash2 className="size-4" /></button>}
                </div>
                </FilaAnimada>
              ))}
              </AnimatePresence>
            </section>
            <section className="rounded-card bg-wash p-5">
              <label htmlFor="obs" className="mb-1 block font-semibold">Observaciones, condición de pago, disponibilidad y plazo de despacho</label>
              <textarea id="obs" rows={3} value={obs} onChange={(e) => setObs(e.target.value)} className={inputCls + " h-auto py-2"} />
            </section>
            {pedido && <HistorialPedido sucesos={historial ?? []} />}
          </div>

          <section className="rounded-card bg-wash p-5">
            <dl className="space-y-2">
              {enDolares && (
                <div className="rounded-lg bg-white p-3 text-sm">
                  <div className="flex justify-between font-semibold"><dt>Mercadería en dólares</dt><dd className="tabular-nums">{formatUsd(calc.filas.reduce((s, f, i) => s + Math.round(aGuardar(parseNum(items[i].precio) || 0, f.iva, items[i].bruto) * (parseNum(items[i].cantidad) || 0) * 100), 0) / 100)}</dd></div>
                  <p className="mt-1 text-xs text-ink-60">{cotizacion ? `Pesos estimados al ${nombreDolar(regDolar)} ${formatPesos(cotizacion)}. ${regDolar.tipo === "acordado" ? "Es el valor cargado en su ficha." : "El valor final es el del día de cada pago."}` : "Cargando la cotización del dólar…"}</p>
                </div>
              )}
              <div className="flex justify-between"><dt>{sinCredito ? "Total mercadería" : "Mercadería sin IVA"}</dt><dd className="tabular-nums">{formatARS(calc.subtotal)}</dd></div>
              {calc.subtotal > 0 && sinCredito && (
                <motion.p role="status" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-1.5 rounded-lg bg-[#c0392b] px-3 py-2 text-xs font-semibold uppercase tracking-wide text-white">
                  <Ban className="size-3.5" /> Sin crédito fiscal de IVA
                </motion.p>
              )}
              {calc.subtotal > 0 && !sinCredito && (
                <div className="rounded-lg bg-white p-3">
                    <div className="flex justify-between text-sm"><dt className="font-medium">IVA{calc.porAlicuota.length === 1 ? ` ${String(calc.porAlicuota[0][0]).replace(".", ",")}%` : ""}</dt><dd className="font-medium tabular-nums text-[#c2410c]">+ {formatARS(calc.ivaTotal)}</dd></div>
                    {/* Barra: de cada $ de mercadería, cuánto es neto y cuánto es IVA. */}
                    <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-wash" role="img" aria-label={`Neto ${formatARS(calc.netoTotal)} e IVA ${formatARS(calc.ivaTotal)}`}>
                      <motion.span initial={false} animate={{ width: `${(calc.netoTotal / calc.bruto) * 100}%` }} transition={{ type: "spring", stiffness: 200, damping: 26 }} className="h-full bg-ink" />
                      <motion.span initial={false} animate={{ width: `${(calc.ivaTotal / calc.bruto) * 100}%` }} transition={{ type: "spring", stiffness: 200, damping: 26 }} className="h-full bg-[#fb923c]" />
                    </div>
                    <div className="mt-1.5 flex justify-between text-xs text-ink-60">
                      <span className="flex items-center gap-1.5"><i className="size-2 rounded-full bg-ink" /> Neto {formatARS(calc.netoTotal)}</span>
                      <span className="flex items-center gap-1.5"><i className="size-2 rounded-full bg-[#fb923c]" /> IVA {formatARS(calc.ivaTotal)}</span>
                    </div>
                    {calc.porAlicuota.length > 1 && (
                      <ul className="mt-2 space-y-0.5 border-t border-line pt-2 text-xs text-ink-60">
                        {calc.porAlicuota.map(([alic, monto]) => <li key={alic} className="flex justify-between"><span>IVA {String(alic).replace(".", ",")}%</span><span className="tabular-nums">{formatARS(monto)}</span></li>)}
                      </ul>
                    )}
                </div>
              )}
              <div className="flex items-center justify-between gap-3"><dt>Envío informado por proveedor</dt>
                <dd><InputMask mascara="importe" aria-label="Envío" value={envio} onChange={(e) => setEnvio(e.target.value)} placeholder="0" className={inputCls + " h-8 w-32 text-right tabular-nums"} /></dd></div>
              <div className="flex items-center justify-between gap-3"><dt>Otros cargos (si corresponde)</dt>
                <dd><InputMask mascara="importe" aria-label="Otros cargos" value={otros} onChange={(e) => setOtros(e.target.value)} placeholder="0" className={inputCls + " h-8 w-32 text-right tabular-nums"} /></dd></div>
              <div className="flex justify-between"><dt>Impuestos adicionales</dt><dd className="tabular-nums">{formatARS(calc.impTotal)}</dd></div>
            </dl>
            <div className="mt-3 flex items-center justify-between rounded-lg bg-ink px-4 py-3 text-white">
              <span className="text-xs font-semibold tracking-wide">TOTAL DEL PEDIDO</span>
              <span className="rounded bg-snow-green px-3 py-1 text-lg font-semibold text-ink"><CountUp value={calc.total} prefix="$" /></span>
            </div>
          </section>
        </div>
      </fieldset>

      <div className="sticky bottom-0 -mx-6 flex items-center gap-3 border-t border-line bg-white px-6 py-4">
        <AnimatePresence mode="wait">
          {error && <motion.p key="e" role="alert" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="text-sm text-[#c0392b]">{error}</motion.p>}
          {okMsg && !error && <motion.p key="o" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="text-sm text-ink-60">{okMsg}</motion.p>}
        </AnimatePresence>
        <div className="ml-auto flex gap-2">
          {pedido && esAdmin && estado === "recibido" && <button type="button" className={btnGhost} onClick={() => setCorrigiendo(true)}>Corregir proveedor</button>}
          {pedido && estado !== "anulado" && <button type="button" className={btnGhost + " bg-wash"} disabled={pending} onClick={() => setEnviar(pedido.id)}><FileText className="size-4" /> PDF para el proveedor</button>}
          {pedido && puedeEscribir && ["borrador", "confirmado"].includes(estado) && <button className={btnPrimary} disabled={pending} type="button" onClick={() => { setDespachando(true); }}>Marcar en camino</button>}
          {pedido && puedeEscribir && estado === "en_camino" && <button className={btnPrimary} disabled={pending} onClick={() => setRecibiendo(true)}>Recibir mercadería</button>}
          {pedido && puedeEscribir && ["borrador", "confirmado", "en_camino"].includes(estado) && <button className={btnGhost} disabled={pending} onClick={async () => { if (await confirmar({ titulo: "¿Anular este pedido?", mensaje: "También se anulan sus pagos pendientes. No se puede deshacer.", confirmar: "Anular pedido", peligro: true })) transicion(() => cambiarEstadoPedido(pedido.id, "anulado")); }}>Anular</button>}
          {editable && <button className={pedido ? btnGhost + " bg-wash" : btnPrimary} disabled={pending || !!enviar} onClick={guardar}>{pending ? "Guardando…" : pedido ? "Guardar cambios" : "Crear pedido"}</button>}
        </div>
      </div>
      <Drawer open={corrigiendo} onClose={() => setCorrigiendo(false)} title="Corregir proveedor" subtitle={pedido ? `#${String(pedido.numero).padStart(5, "0")}` : undefined} width={460}>
        {pedido && corrigiendo && <CorregirProveedor pedidoId={pedido.id} actual={pedido.proveedor_id} pagado={pagado} proveedores={proveedores} onCancel={() => setCorrigiendo(false)}
          onDone={() => { setCorrigiendo(false); setProveedorId(""); window.location.reload(); }} />}
      </Drawer>
      <Drawer open={despachando} onClose={() => setDespachando(false)} title="¿El proveedor ya despachó?" subtitle={pedido ? `#${String(pedido.numero).padStart(5, "0")}` : undefined} width={440}>
        {pedido && despachando && <Despacho pedidoId={pedido.id} pedido={pedido.fecha} envio={parseNum(envio) || 0} onCancel={() => setDespachando(false)} onConfirm={(v, fecha) => { setDespachando(false); transicion(() => despacharPedido(pedido.id, v, fecha)); }} />}
      </Drawer>
      <Drawer open={recibiendo} onClose={() => setRecibiendo(false)} title="Recibir mercadería" subtitle={pedido ? `#${String(pedido.numero).padStart(5, "0")}` : undefined} width={620}>
        {pedido && recibiendo && <Recepcion pedidoId={pedido.id} desde={pedido.fecha_despacho ?? pedido.fecha} items={pedido.items} onCancel={() => setRecibiendo(false)} onDone={() => { setRecibiendo(false); router.refresh(); }} />}
      </Drawer>
      {enviar && <EnviarOrden id={enviar} titulo={pedido ? "Enviar al proveedor" : "Pedido creado"} onClose={pedido ? () => setEnviar(null) : () => void seguir()} />}
    </>
  );
}
