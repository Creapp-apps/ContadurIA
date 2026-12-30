"use client";
import { FileCheck2, FileUp, MessageCircle, Unlink } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { desvincularFactura, vincularFactura } from "@/app/(app)/facturas/actions";
import { enlaceWhatsApp, numeroWhatsApp } from "@/components/pipeline/plantillas";
import { RevisarCompra } from "./revision";
import { CargarComprobante } from "@/components/proveedores/cargar-comprobante";
import { Drawer } from "@/components/ui/drawer";
import { Badge, Empty, PageHeader, Segmented, btnGhost } from "@/components/ui/page";
import { Select } from "@/components/ui/select";
import { confirmar } from "@/lib/confirmar";
import { EMITE, FACTURAS_LEGALES, sinFacturaLegal } from "@/lib/facturas";
import { formatPesos } from "@/lib/pesos";
import { cn } from "@/lib/utils";

export type Factura = { id: string; proveedorId: string; nombre: string; fecha: string; total: number };
export type Compra = { id: string; numero: number; fecha: string; total: number; proveedorId: string; proveedor: string; cuit: string | null; emite: string | null; contacto: string; telefono: string | null; factura: Factura | null };
const nro = (n: number) => `#${String(n).padStart(5, "0")}`;
const fechaCorta = (f: string) => f.split("-").reverse().join("/");
const hace = (desde: string, hoy: string) => { const n = Math.round((Date.parse(hoy) - Date.parse(desde)) / 86_400_000); return n <= 0 ? "de hoy" : n === 1 ? "hace 1 día" : `hace ${n} días`; };

export function FacturasView({ compras, facturas, empresa, puedeEscribir, hoy }: { compras: Compra[]; facturas: Factura[]; empresa: string; puedeEscribir: boolean; hoy: string }) {
  const router = useRouter();
  const [vista, setVista] = useState<"pendientes" | "con">("pendientes");
  const [proveedor, setProveedor] = useState("");
  const [cargando, setCargando] = useState<Compra | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const pendientes = compras.filter((c) => !c.factura);
  const con = compras.filter((c) => c.factura).reverse();
  const visibles = (vista === "pendientes" ? pendientes : con).filter((c) => !proveedor || c.proveedorId === proveedor);
  const proveedores = [...new Map(compras.map((c) => [c.proveedorId, c.proveedor]))].sort((a, b) => a[1].localeCompare(b[1]));

  return (
    <>
      <PageHeader title="Facturas pendientes" subtitle="Compras recibidas que todavía no tienen una factura válida ante ARCA."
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
  const numero = numeroWhatsApp(c.telefono);
  const hacer = (accion: () => ReturnType<typeof vincularFactura>) => start(async () => { setError(null); const r = await accion(); if (!r.ok) setError(r.error); else router.refresh(); });
  const quitar = async () => {
    if (!(await confirmar({ titulo: "¿Quitar la factura de esta orden?", mensaje: `La orden ${nro(c.numero)} vuelve a quedar pendiente. El comprobante no se borra.`, confirmar: "Quitar" }))) return;
    hacer(() => desvincularFactura(c.id));
  };
  const pedir = `Hola ${c.contacto || c.proveedor} 👋 Te escribimos de ${empresa}.\nNos falta la factura de la compra ${nro(c.numero)} del ${fechaCorta(c.fecha)} por ${formatPesos(c.total)}. ¿Nos la podés enviar? Gracias.`;
  return (
    <li className={cn("rounded-xl border bg-white p-3", !c.factura && sinFacturaLegal(c.emite) ? "border-[#c2410c]/40" : "border-line")}>
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{c.proveedor} {c.emite ? <Badge tone={sinFacturaLegal(c.emite) ? "red" : "gray"}>{sinFacturaLegal(c.emite) ? (c.emite === "ninguno" ? "No emite factura" : "Emite factura X") : `Emite ${EMITE.find(([k]) => k === c.emite)?.[1]}`}</Badge> : <Badge tone="yellow">Sin definir qué emite</Badge>}</p>
          <p className="text-xs text-ink-40"><Link href={`/pedidos/${c.id}`} className="underline">Orden {nro(c.numero)}</Link> · recibida el {fechaCorta(c.fecha)}{!c.factura && ` · ${hace(c.fecha, hoy)}`}</p>
          {c.factura && <p className="text-sm">{c.factura.nombre} · {fechaCorta(c.factura.fecha)} · {formatPesos(c.factura.total)}</p>}
        </div>
        <b className="tabular-nums">{formatPesos(c.total)}</b>
        {puedeEscribir && c.factura && <RevisarCompra pedidoId={c.id} />}
        {puedeEscribir && (c.factura ? (
          <button type="button" disabled={pending} onClick={() => void quitar()} className={btnGhost}><Unlink className="size-4" /> Quitar</button>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            {facturas.length > 0 && <Select value="" onChange={(id) => { if (id) hacer(() => vincularFactura(c.id, id)); }} disabled={pending} placeholder="Vincular factura ya cargada" options={facturas.map((f) => [f.id, `${f.nombre} · ${formatPesos(f.total)}`] as const)} className="h-10 w-72 text-sm" aria-label={`Factura de la orden ${nro(c.numero)}`} />}
            {numero && <a href={enlaceWhatsApp(numero, pedir)} target="_blank" rel="noopener noreferrer" className={btnGhost + " bg-wash"}><MessageCircle className="size-4" /> Pedirla</a>}
            <button type="button" onClick={onCargar} className={btnGhost + " bg-wash"}><FileUp className="size-4" /> Cargar factura</button>
          </div>
        ))}
      </div>
      {error && <p role="alert" className="mt-2 text-xs text-[#c0392b]">{error}</p>}
    </li>
  );
}
