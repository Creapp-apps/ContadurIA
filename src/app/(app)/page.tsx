import { Suspense } from "react";
import { Cargando } from "@/components/shell/cargando";
import { Card, CardHead } from "@/components/dashboard/card";
import { CostCard, type Desglose } from "@/components/dashboard/cost-card";
import { KpiTile } from "@/components/dashboard/kpi-tile";
import { LineChart } from "@/components/dashboard/line-chart";
import { OrdersCard, SuppliersCard } from "@/components/dashboard/lists";
import { RightPanel } from "@/components/shell/right-panel";
import { getContext } from "@/lib/auth";
import { MESES, formatNum } from "@/lib/format";

type Resumen = {
  compras_mes: number; compras_mes_anterior: number; deuda: number; vencen_semana: number;
  serie: { mes: string; compras: number; pagos: number }[];
  receta: { nombre: string; producto: string; precio_venta: number | null; costo_unitario: number; desglose: Desglose[] } | null;
  proveedores: { nombre: string; total: number }[];
  pedidos: { numero: number; proveedor: string; estado: string }[];
  vencimientos: { proveedor: string; monto: number; fecha: string; dias: number }[];
  iva_credito_mes: number; percepciones_mes: number;
};

// Monto en pesos -> { value, decimals, suffix } para el contador (millones desde $1 M).
function monto(n: number) {
  return Math.abs(n) >= 1_000_000 ? { value: n / 1_000_000, decimals: 1, suffix: " M" } : { value: n, decimals: 0, suffix: "" };
}
const pct = (a: number, b: number) => (b > 0 ? `${a >= b ? "+" : "−"}${formatNum(Math.abs(((a - b) / b) * 100), 1)}%` : "—");

async function Datos() {
  const { supabase, orgId, orgNombre } = await getContext();
  const [{ data }, { data: aud }] = await Promise.all([
    supabase.rpc("dashboard_resumen", { p_org: orgId }),
    supabase.rpc("auditoria_reciente", { p_org: orgId, p_limite: 3 }),
  ]);
  const r = data as unknown as Resumen;
  const m = r.receta;
  const margen = m?.precio_venta ? ((m.precio_venta - m.costo_unitario) / m.precio_venta) * 100 : null;
  const c = monto(r.compras_mes), d = monto(r.deuda);

  const kpis = [
    { id: "compras", label: "Compras del mes", value: c.value, decimals: c.decimals, prefix: "$", suffix: c.suffix, delta: r.compras_mes_anterior > 0 ? pct(r.compras_mes, r.compras_mes_anterior) : "Sin mes previo", up: r.compras_mes_anterior > 0 ? r.compras_mes >= r.compras_mes_anterior : null, tone: "blue" as const },
    { id: "deuda", label: "Deuda proveedores", value: d.value, decimals: d.decimals, prefix: "$", suffix: d.suffix, delta: r.vencen_semana ? `${r.vencen_semana} vencen en 7 d` : "Al día", up: r.vencen_semana > 0, tone: "gray" as const },
    { id: "costo", label: "Costo real / unidad", value: m?.costo_unitario ?? 0, decimals: 0, prefix: "$", suffix: "", delta: m?.producto ?? "Sin recetas", up: null, tone: "violet" as const },
    { id: "margen", label: "Margen bruto", value: margen ?? 0, decimals: 1, prefix: "", suffix: "%", delta: margen === null ? "Sin precio" : "s/ venta", up: null, tone: "gray" as const },
  ];
  const labels = r.serie.map((s) => MESES[Number(s.mes.slice(5)) - 1]);
  const iniciales = (n: string) => n.split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  const hace = (iso: string) => new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
  const TABLAS: Record<string, string> = { proveedores: "un proveedor", productos: "un producto", pedidos_compra: "un pedido", pagos: "un pago", recetas: "una receta", pedido_items: "ítems de pedido", impuestos_pedido: "impuestos", receta_items: "insumos", receta_costos: "costos", ordenes_produccion: "una producción", campos_personalizados: "un campo" };
  const VERBO: Record<string, string> = { INSERT: "creó", UPDATE: "modificó", DELETE: "eliminó" };
  const panel = {
    vencimientos: r.vencimientos, iva: r.iva_credito_mes, percepciones: r.percepciones_mes,
    auditoria: (aud ?? []).map((a) => ({ quien: iniciales(a.autor), texto: `${a.autor.split(" ")[0]} ${VERBO[a.operacion] ?? a.operacion} ${TABLAS[a.tabla] ?? a.tabla}`, cuando: hace(a.created_at) })),
  };

  return (
    <>
      <main className="flex min-w-0 flex-1 flex-col gap-4 overflow-auto p-6">
        <div className="flex items-center gap-4 text-ink-40"><span>Paneles</span><span>/</span><b className="font-normal text-ink">Resumen</b></div>
        <section>
          <h2 className="py-1 text-sm font-semibold">Hoy · {orgNombre}</h2>
          <div className="mt-2 grid grid-cols-4 gap-4">{kpis.map((k, i) => <KpiTile key={k.id} kpi={k} i={i} />)}</div>
        </section>
        <div className="grid grid-cols-[1.7fr_1fr] gap-4">
          <Card>
            <CardHead title="Compras vs. pagos" hint="Últimos 12 meses">
              <div className="flex gap-4 text-xs text-ink-60">
                <span><i className="mr-1 inline-block size-1.5 rounded-full bg-ink align-middle" />Compras</span>
                <span><i className="mr-1 inline-block size-1.5 rounded-full bg-[#a8c5da] align-middle" />Pagos</span>
              </div>
            </CardHead>
            <LineChart serieA={r.serie.map((s) => s.compras)} serieB={r.serie.map((s) => s.pagos)} labels={labels} />
          </Card>
          <SuppliersCard filas={r.proveedores} />
        </div>
        <div className="grid grid-cols-[1.7fr_1fr] gap-4">
          <CostCard receta={m} />
          <OrdersCard filas={r.pedidos} />
        </div>
      </main>
      <RightPanel datos={panel} />
    </>
  );
}

export default function Resumen() {
  return <Suspense fallback={<Cargando ruta="/" />}><Datos /></Suspense>;
}
