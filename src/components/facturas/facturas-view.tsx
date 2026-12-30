"use client";
import { AnimatePresence, motion } from "motion/react";
import { Check, FileCheck2, FileUp, MessageCircle, TriangleAlert, Unlink } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { darPorBuena, desvincularFactura, reabrirFactura, vincularFactura } from "@/app/(app)/facturas/actions";
import { enlaceWhatsApp, numeroWhatsApp } from "@/components/pipeline/plantillas";
import { RevisarCompra } from "./revision";
import { Justificacion, justificado } from "@/components/pedidos/justificacion";
import { CargarComprobante } from "@/components/proveedores/cargar-comprobante";
import { Drawer } from "@/components/ui/drawer";
import { Badge, Empty, PageHeader, Segmented, btnGhost, btnPrimary } from "@/components/ui/page";
import { Select } from "@/components/ui/select";
import { confirmar } from "@/lib/confirmar";
import { EMITE, FACTURAS_LEGALES, sinFacturaLegal } from "@/lib/facturas";
import { formatPesos } from "@/lib/pesos";
import type { EstadoFactura } from "@/lib/facturacion";
import { cn } from "@/lib/utils";

export type Factura = { id: string; proveedorId: string; nombre: string; fecha: string; total: number };
export type Compra = { envio: number; estado: EstadoFactura; falta: number; facturado: number; comprado: number; junto: number[]; nota: string | null; facturas: Factura[]; id: string; numero: number; fecha: string; total: number; proveedorId: string; proveedor: string; cuit: string | null; emite: string | null; contacto: string; telefono: string | null; };
const nro = (n: number) => `#${String(n).padStart(5, "0")}`;
const fechaCorta = (f: string) => f.split("-").reverse().join("/");
const hace = (desde: string, hoy: string) => { const n = Math.round((Date.parse(hoy) - Date.parse(desde)) / 86_400_000); return n <= 0 ? "de hoy" : n === 1 ? "hace 1 día" : `hace ${n} días`; };

export function FacturasView({ compras, facturas, empresa, puedeEscribir, hoy }: { compras: Compra[]; facturas: Factura[]; empresa: string; puedeEscribir: boolean; hoy: string }) {
  const router = useRouter();
  const [vista, setVista] = useState<"pendientes" | "con">("pendientes");
  const [proveedor, setProveedor] = useState("");
  const [cargando, setCargando] = useState<Compra | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const resuelta = (c: Compra) => c.estado === "ok" || c.estado === "aceptada";
  const pendientes = compras.filter((c) => !resuelta(c));
  const con = compras.filter(resuelta).reverse();
  const visibles = (vista === "pendientes" ? pendientes : con).filter((c) => !proveedor || c.proveedorId === proveedor);
  const proveedores = [...new Map(compras.map((c) => [c.proveedorId, c.proveedor]))].sort((a, b) => a[1].localeCompare(b[1]));

  return (
    <>
      <PageHeader title="Facturas pendientes" subtitle="Compras recibidas sin factura, o con una factura que no coincide."
        action={<Segmented id="facturas-vista" value={vista} onChange={setVista} options={[["pendientes", `Pendientes (${pendientes.length})`], ["con", `Con factura (${con.length})`]]} />} />
      <div className="flex flex-wrap items-center gap-2">
        <Select value={proveedor} onChange={setProveedor} placeholder="Todos los proveedores" options={proveedores} className="h-10 w-64" aria-label="Proveedor" />
        <p className="ml-auto text-sm text-ink-60">{visibles.length} {visibles.length === 1 ? "compra" : "compras"} · <b className="tabular-nums text-ink">{formatPesos(visibles.reduce((s, c) => s + c.total, 0))}</b></p>
      </div>
      {aviso && <p role="alert" className="rounded-xl bg-snow-yellow p-3 text-sm">{aviso}</p>}
      {visibles.length === 0 ? (
        <Empty icon={FileCheck2} title={vista === "pendientes" ? "No falta ninguna factura" : "Todavía no hay compras con factura"} text={vista === "pendientes" ? "Cuando recibas un pedido, aparece acá hasta que tenga su factura." : "Vinculá una factura desde Pendientes."} />
      ) : (
        <ul className="space-y-2">
          {visibles.map((c) => <Fila key={c.id} c={c} facturas={facturas.filter((f) => f.proveedorId === c.proveedorId)} empresa={empresa} puedeEscribir={puedeEscribir} hoy={hoy} onCargar={() => { setAviso(null); setCargando(c); }} />)}
        </ul>
      )}
      <Drawer open={!!cargando} onClose={() => setCargando(null)} title="Cargar factura" subtitle={cargando ? `${cargando.proveedor} · Orden ${nro(cargando.numero)}` : undefined} width={1040}>
        {cargando && <CargarComprobante proveedores={[{ id: cargando.proveedorId, nombre: cargando.proveedor, cuit: cargando.cuit }]} onSucio={() => {}}
          onDone={() => { setCargando(null); router.refresh(); }}
          onGuardado={async (g) => {
            // La factura recién cargada queda pegada a la orden desde la que se cargó.
            if (g.proveedorId !== cargando.proveedorId) { setAviso(`El comprobante quedó en otro proveedor: la orden ${nro(cargando.numero)} sigue pendiente.`); return; }
            if (!FACTURAS_LEGALES.includes(g.tipo)) { setAviso(`Ese comprobante no es una factura A, B, C o M: la orden ${nro(cargando.numero)} sigue pendiente.`); return; }
            const r = await vincularFactura(cargando.id, g.comprobanteId);
            if (!r.ok) setAviso(r.error);
          }} />}
      </Drawer>
    </>
  );
}

function Fila({ c, facturas, empresa, puedeEscribir, hoy, onCargar }: { c: Compra; facturas: Factura[]; empresa: string; puedeEscribir: boolean; hoy: string; onCargar: () => void }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [justificando, setJustificando] = useState(false);
  const [nota, setNota] = useState("");
  const numero = numeroWhatsApp(c.telefono);
  const hacer = (accion: () => ReturnType<typeof vincularFactura>) => start(async () => { setError(null); const r = await accion(); if (!r.ok) setError(r.error); else { setJustificando(false); router.refresh(); } });
  const quitar = async (f: Factura) => {
    if (!(await confirmar({ titulo: "¿Quitar esta factura de la orden?", mensaje: `${f.nombre} por ${formatPesos(f.total)}. El comprobante no se borra.`, confirmar: "Quitar" }))) return;
    hacer(() => desvincularFactura(c.id, f.id));
  };
  const resuelta = c.estado === "ok" || c.estado === "aceptada", descuadra = c.estado === "falta" || c.estado === "sobra";
  const libres = facturas.filter((f) => !c.facturas.some((x) => x.id === f.id));
  const pide = c.estado === "falta" ? `Nos falta facturar ${formatPesos(c.falta)} de la compra ${nro(c.numero)} del ${fechaCorta(c.fecha)}.` : `Nos falta la factura de la compra ${nro(c.numero)} del ${fechaCorta(c.fecha)} por ${formatPesos(c.total)}.`;
  const pedir = `Hola ${c.contacto || c.proveedor} 👋 Te escribimos de ${empresa}.\n${pide} ¿Nos la podés enviar? Gracias.`;
  return (
    <li className={cn("rounded-xl border bg-white p-3", descuadra ? "border-2 border-[#c0392b]/60" : !resuelta && sinFacturaLegal(c.emite) ? "border-[#c2410c]/40" : "border-line")}>
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{c.proveedor} {c.emite ? <Badge tone={sinFacturaLegal(c.emite) ? "red" : "gray"}>{sinFacturaLegal(c.emite) ? (c.emite === "ninguno" ? "No emite factura" : "Emite factura X") : EMITE.find(([k]) => k === c.emite)?.[1]}</Badge> : null}</p>
          <p className="text-xs text-ink-40"><Link href={`/pedidos/${c.id}`} className="underline">Orden {nro(c.numero)}</Link> · recibida el {fechaCorta(c.fecha)}{!resuelta && ` · ${hace(c.fecha, hoy)}`}{c.junto.length > 0 && ` · facturada junto con ${c.junto.map(nro).join(", ")}`}</p>
        </div>
        <b className="tabular-nums">{formatPesos(c.total)}</b>
        {puedeEscribir && c.facturas.length > 0 && <RevisarCompra pedidoId={c.id} />}
        {puedeEscribir && !resuelta && <div className="flex flex-wrap items-center gap-2">
          {libres.length > 0 && <Select value="" onChange={(id) => { if (id) hacer(() => vincularFactura(c.id, id)); }} disabled={pending} placeholder="Vincular factura ya cargada" options={libres.map((f) => [f.id, `${f.nombre} · ${formatPesos(f.total)}`])} className="h-9 w-64" aria-label="Vincular factura ya cargada" />}
          {numero && <a href={enlaceWhatsApp(numero, pedir)} target="_blank" rel="noopener noreferrer" className={btnGhost + " bg-wash"}><MessageCircle className="size-4" /> Pedirla</a>}
          {c.estado !== "sobra" && <button type="button" onClick={onCargar} className={btnGhost + " bg-wash"}><FileUp className="size-4" /> {c.facturas.length ? "Cargar otra factura" : "Cargar factura"}</button>}
        </div>}
      </div>

      {c.facturas.length > 0 && <ul className="mt-2 space-y-1">
        {c.facturas.map((f) => <li key={f.id} className="flex items-center gap-2 rounded-lg bg-wash px-2.5 py-1.5 text-sm">
          <span className="min-w-0 flex-1 truncate">{f.nombre} · {fechaCorta(f.fecha)}</span>
          <b className="tabular-nums">{formatPesos(f.total)}</b>
          {puedeEscribir && <button type="button" disabled={pending} onClick={() => void quitar(f)} aria-label={`Quitar ${f.nombre}`} title="Quitar de esta orden" className="grid size-7 place-items-center rounded-md text-ink-40 hover:bg-snow-red hover:text-[#c0392b]"><Unlink className="size-3.5" /></button>}
        </li>)}
      </ul>}

      {descuadra && <motion.div role="alert" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-[#c0392b]/[.07] px-3 py-2">
        <TriangleAlert className="size-5 flex-none text-[#c0392b]" />
        <p className="min-w-0 flex-1 text-sm">
          <b className="text-[#c0392b]">{c.estado === "falta" ? `Falta facturar ${formatPesos(c.falta)}` : `Facturaron ${formatPesos(-c.falta)} de más`}</b>
          <span className="block text-xs text-ink-60">Compra {formatPesos(c.comprado)} · facturado {formatPesos(c.facturado)}{c.envio > 0 && Math.abs(c.falta - c.envio) <= 1 && " · coincide con el envío"}</span>
        </p>
        {puedeEscribir && <button type="button" aria-expanded={justificando} onClick={() => setJustificando((v) => !v)} className={btnGhost + " bg-white"}><Check className="size-4" /> Dar por buena</button>}
      </motion.div>}

      <AnimatePresence initial={false}>
        {justificando && descuadra && (
          <motion.form initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden" onSubmit={(e) => { e.preventDefault(); if (justificado(nota)) hacer(() => darPorBuena(c.id, nota)); }}>
            <div className="space-y-2 pt-2">
              <Justificacion titulo="Vas a aceptar una factura que no coincide" value={nota} onChange={setNota} />
              <button type="submit" disabled={pending || !justificado(nota)} className={btnPrimary + " disabled:opacity-50"}>{pending ? "Guardando…" : "Aceptar y cerrar"}</button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {c.estado === "aceptada" && <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-[#fef9c3] px-3 py-2 text-xs text-[#713f12]">
        <p className="min-w-0 flex-1"><b>Aceptada con diferencia</b> (facturado {formatPesos(c.facturado)} de {formatPesos(c.comprado)}): «{c.nota}»</p>
        {puedeEscribir && <button type="button" disabled={pending} onClick={() => hacer(() => reabrirFactura(c.id))} className="font-semibold underline">Reabrir</button>}
      </div>}
      {error && <p role="alert" className="mt-2 text-xs text-[#c0392b]">{error}</p>}
    </li>
  );
}
