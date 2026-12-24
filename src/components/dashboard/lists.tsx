"use client";
import { Plus } from "lucide-react";
import { BotonLink } from "@/components/ui/boton-link";
import { formatARS } from "@/lib/format";
import { Card, CardHead } from "./card";

const ESTADO: Record<string, [string, string]> = { borrador: ["Borrador", "bg-wash"], confirmado: ["Confirmado", "bg-snow-blue"], en_camino: ["En camino", "bg-snow-yellow"], recibido: ["Recibido", "bg-snow-green"], anulado: ["Anulado", "bg-snow-red"] };
const th = "pb-2 text-left text-xs font-normal text-ink-40 last:text-right";
const td = "whitespace-nowrap border-t border-line py-2 last:text-right";
const sigla = (n: string) => n.split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();

export function SuppliersCard({ filas }: { filas: { nombre: string; total: number }[] }) {
  return (
    <Card>
      <CardHead title="Proveedores" hint="12 meses" />
      {filas.length === 0 ? <p className="py-6 text-center text-ink-40">Sin compras todavía.</p> : (
        <table className="w-full">
          <thead><tr><th className={th}>Nombre</th><th className={th}>Total</th></tr></thead>
          <tbody>
            {filas.map((p) => (
              <tr key={p.nombre} className="transition-colors hover:bg-black/[.03]">
                <td className={td}><span className="flex items-center gap-2"><i className="grid size-6 flex-none place-items-center rounded-full bg-snow-violet text-[10px] font-semibold not-italic">{sigla(p.nombre)}</i><span className="truncate">{p.nombre}</span></span></td>
                <td className={td + " tabular-nums"}>{formatARS(p.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );
}

export function OrdersCard({ filas }: { filas: { numero: number; proveedor: string; estado: string }[] }) {
  return (
    <Card>
      <CardHead title="Últimos pedidos" />
      {filas.length === 0 ? <div className="flex flex-col items-center gap-3 py-6 text-center text-ink-40"><p>Todavía no cargaste pedidos.</p><BotonLink href="/pedidos/nuevo" icono={Plus}>Nuevo pedido</BotonLink></div> : (
        <table className="w-full">
          <thead><tr><th className={th}>Proveedor</th><th className={th}>Estado</th></tr></thead>
          <tbody>
            {filas.map((p) => (
              <tr key={p.numero} className="transition-colors hover:bg-black/[.03]">
                <td className={td}><span className="mr-2 text-xs tabular-nums text-ink-40">#{String(p.numero).padStart(5, "0")}</span>{p.proveedor}</td>
                <td className={td}><span className={`rounded-full px-2 text-xs ${ESTADO[p.estado]?.[1] ?? "bg-wash"}`}>{ESTADO[p.estado]?.[0] ?? p.estado}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );
}
