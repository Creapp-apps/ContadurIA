import { PackageCheck } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { Cargando } from "@/components/shell/cargando";
import { Badge, Empty, PageHeader, td, th } from "@/components/ui/page";
import { getContext } from "@/lib/auth";
import { todo } from "@/lib/capas";
import { cargarExistencias } from "@/lib/existencias";
import { formatNum } from "@/lib/format";
import { aReponer } from "@/lib/reposicion-minimos";

const u = (n: number) => formatNum(n, n % 1 ? 2 : 0);

async function Datos() {
  const { supabase } = await getContext();
  const [{ productos }, ingresos] = await Promise.all([
    cargarExistencias(supabase),
    todo((d) => supabase.from("movimientos_stock").select("producto_id, pedido_items(pedidos_compra(proveedores(nombre)))").eq("tipo", "ingreso_compra").order("fecha", { ascending: false }).order("id").range(d, d + 999)),
  ]);
  // A quién se le compró la última vez.
  const proveedor = new Map<string, string>();
  for (const m of ingresos) {
    const nombre = m.pedido_items?.pedidos_compra?.proveedores?.nombre;
    if (nombre && !proveedor.has(m.producto_id)) proveedor.set(m.producto_id, nombre);
  }
  const filas = aReponer(productos.filter((p) => p.activo));

  return (
    <>
      <PageHeader title="Reposición" subtitle="Lo que está por debajo del stock mínimo" />
      {filas.length === 0 ? <Empty icon={PackageCheck} title="No hay nada para reponer" text="Cuando un producto baje de su stock mínimo, aparece acá. El mínimo se carga en cada producto, desde Stock." /> : (
        <div className="overflow-x-auto rounded-card bg-wash p-2">
          <table className="w-full min-w-[720px]">
            <thead><tr><th className={th}>Producto</th><th className={th}>Último proveedor</th><th className={th + " text-right"}>Stock</th><th className={th + " text-right"}>Mínimo</th><th className={th + " text-right"}>Ya viene</th><th className={th}>Qué hacer</th></tr></thead>
            <tbody>
              {filas.map((f) => (
                <tr key={f.id} className="border-t border-line hover:bg-black/[.03]">
                  <td className={td}><b className="font-medium">{f.nombre}</b>{f.color && <span className="block text-xs text-ink-40">{f.color}</span>}</td>
                  <td className={td}>{proveedor.get(f.id) ?? <span className="text-ink-40">Sin compras todavía</span>}</td>
                  <td className={td + " text-right tabular-nums"}>{u(f.stock)}</td>
                  <td className={td + " text-right tabular-nums text-ink-60"}>{u(f.stock_minimo)}</td>
                  <td className={td + " text-right tabular-nums text-ink-60"}>{f.enViaje ? u(f.enViaje) : "—"}</td>
                  <td className={td}>{f.falta > 0 ? <Badge tone="red">Pedir {u(f.falta)}</Badge> : <Badge tone="yellow">Cubierto con lo que viene</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Link href="/pedidos" className="self-start text-sm font-semibold text-[#c2410c] hover:underline">Ir a Pedidos de compra</Link>
    </>
  );
}
export default function Page() {
  return <main className="flex min-w-0 flex-1 flex-col gap-4 overflow-auto p-6"><Suspense fallback={<Cargando ruta="/reposicion" />}><Datos /></Suspense></main>;
}
