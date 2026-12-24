import { Sidebar } from "@/components/shell/sidebar";
import { RightPanel } from "@/components/shell/right-panel";
import { KpiTile } from "@/components/dashboard/kpi-tile";
import { Card, CardHead } from "@/components/dashboard/card";
import { LineChart } from "@/components/dashboard/line-chart";
import { CostCard } from "@/components/dashboard/cost-card";
import { OrdersCard, SuppliersCard } from "@/components/dashboard/lists";
import { compras, kpis, pagos } from "@/lib/mock-data";

export default function Resumen() {
  return (
    <div className="flex h-full">
      <Sidebar />
      <main className="flex min-w-0 flex-1 flex-col gap-4 overflow-auto p-6">
        <div className="flex items-center gap-4 text-ink-40">
          <span>Paneles</span><span>/</span><b className="font-normal text-ink">Resumen</b>
          <span className="rounded-full border border-dashed border-line px-2.5 text-xs">datos de ejemplo</span>
        </div>
        <section>
          <h2 className="py-1 text-sm font-semibold">Hoy · Made in Mate</h2>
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
            <LineChart serieA={compras} serieB={pagos} />
          </Card>
          <SuppliersCard />
        </div>
        <div className="grid grid-cols-[1.7fr_1fr] gap-4">
          <CostCard />
          <OrdersCard />
        </div>
      </main>
      <RightPanel />
    </div>
  );
}
