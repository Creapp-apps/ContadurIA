"use client";
import { pedidos, proveedores } from "@/lib/mock-data";
import { Card, CardHead } from "./card";

const estado = { Recibido: "bg-snow-green", "En camino": "bg-snow-yellow", Confirmado: "bg-snow-blue" } as const;
const th = "pb-2 text-left text-xs font-normal text-ink-40 last:text-right";
const td = "whitespace-nowrap border-t border-line py-2 last:text-right";

export function SuppliersCard() {
  return (
    <Card>
      <CardHead title="Proveedores" hint="12 meses" />
      <table className="w-full">
        <thead><tr><th className={th}>Nombre</th><th className={th}>Total</th></tr></thead>
        <tbody>
          {proveedores.map((p) => (
            <tr key={p.sigla} className="transition-colors hover:bg-black/[.03]">
              <td className={td}><span className="flex items-center gap-2"><i className="grid size-6 place-items-center rounded-full bg-snow-violet text-[10px] font-semibold not-italic">{p.sigla}</i>{p.nombre}</span></td>
              <td className={td}>${p.total.toLocaleString("es-AR", { minimumFractionDigits: 1 })} M</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

export function OrdersCard() {
  return (
    <Card>
      <CardHead title="Últimos pedidos" />
      <table className="w-full">
        <thead><tr><th className={th}>Proveedor</th><th className={th}>Estado</th></tr></thead>
        <tbody>
          {pedidos.map((p) => (
            <tr key={p.proveedor} className="transition-colors hover:bg-black/[.03]">
              <td className={td}>{p.proveedor}</td>
              <td className={td}><span className={`rounded-full px-2 text-xs ${estado[p.estado]}`}>{p.estado}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
