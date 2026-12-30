"use client";
import { FileUp, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { vincularFactura } from "@/app/(app)/facturas/actions";
import { CargarComprobante } from "@/components/proveedores/cargar-comprobante";
import { Drawer } from "@/components/ui/drawer";
import { btnGhost } from "@/components/ui/page";
import { FACTURAS_LEGALES } from "@/lib/facturas";
import { formatPesos } from "@/lib/pesos";
import { abrirComprobantes } from "@/lib/visor-store";

type Props = { pedidoId: string; numero: number; proveedor: { id: string; nombre: string; cuit: string | null }; facturas: { id: string; nombre: string; total: number }[]; puedeEscribir: boolean };

/** La factura se carga desde su pedido: queda ligada y aparece sola en la cuenta corriente. */
export function FacturaDelPedido({ pedidoId, numero, proveedor, facturas, puedeEscribir }: Props) {
  const router = useRouter();
  const [cargando, setCargando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const orden = `#${String(numero).padStart(5, "0")}`;
  return (
    <section aria-label="Factura del pedido" className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-white px-4 py-3 text-sm">
      <b className="font-semibold">Factura</b>
      {facturas.length === 0 ? <span className="rounded-full bg-[#fef08a] px-2 py-0.5 text-[11px] font-semibold text-[#713f12]">Falta factura</span>
        : facturas.map((f) => <button key={f.id} type="button" onClick={() => abrirComprobantes({ pedidoId, tipo: "factura" })} className="rounded-full border border-line px-3 py-1 text-xs font-medium hover:border-ink-40">{f.nombre} · {formatPesos(f.total)}</button>)}
      {puedeEscribir && <button type="button" onClick={() => { setAviso(null); setCargando(true); }} className={btnGhost + " ml-auto bg-wash"}><FileUp className="size-4" /> {facturas.length ? "Cargar otra factura" : "Cargar factura"}</button>}
      {aviso && <p role="alert" className="flex w-full gap-2 rounded-lg border border-[#d97706] bg-[#fef3c7] px-3 py-2 text-[#92400e]"><TriangleAlert className="mt-0.5 size-4 flex-none" />{aviso}</p>}
      <Drawer open={cargando} onClose={() => setCargando(false)} title="Cargar factura" subtitle={`${proveedor.nombre} · Orden ${orden}`} width={1040}>
        {cargando && <CargarComprobante proveedores={[proveedor]} onSucio={() => {}} onDone={() => { setCargando(false); router.refresh(); }}
          onGuardado={async (g) => {
            if (g.proveedorId !== proveedor.id) { setAviso(`El comprobante quedó en otro proveedor: la orden ${orden} sigue sin factura.`); return; }
            if (!FACTURAS_LEGALES.includes(g.tipo)) { setAviso(`Ese comprobante no es una factura A, B, C o M: la orden ${orden} sigue sin factura.`); return; }
            const r = await vincularFactura(pedidoId, g.comprobanteId);
            if (!r.ok) setAviso(r.error);
          }} />}
      </Drawer>
    </section>
  );
}
