/** Saldo a favor por proveedor: notas de crédito, descuentos de reclamos y plata pagada de más. Sale de v_saldos_a_favor. */
export type Lote = {
  tipo: "nota" | "reclamo" | "sobrante"; origen_id: string; proveedor_id: string; pedido_id: string | null;
  numero: number | null; fecha: string; descripcion: string | null; total: number; usado: number; disponible: number;
};
/** La vista devuelve todo como opcional y los importes como texto. */
export const aLotes = (filas: Record<string, unknown>[]) => filas.map((f) => ({ ...f, total: Number(f.total), usado: Number(f.usado), disponible: Number(f.disponible) })) as Lote[];

const orden = (n: number | null) => `#${String(n).padStart(5, "0")}`;
export const detalleLote = (l: Lote) =>
  l.tipo === "nota" ? `Nota de crédito ${l.descripcion ?? "sin número"}`
  : l.tipo === "reclamo" ? `Descuento por reclamo de ${l.descripcion} · orden ${orden(l.numero)}`
  : `Pagado de más en la orden ${orden(l.numero)}`;

export const favorDe = (lotes: Lote[], proveedorId: string) =>
  lotes.reduce((s, l) => (l.proveedor_id === proveedorId ? s + Math.round(l.disponible * 100) : s), 0) / 100;

/** Lo que un pedido todavía tiene pendiente, para marcarlo. */
export function marcasDePedidos(lotes: Lote[], conReclamo: string[], formato: (n: number) => string) {
  const favor = new Map<string, number>();
  for (const l of lotes) if (l.pedido_id && l.disponible > 0.004) favor.set(l.pedido_id, (favor.get(l.pedido_id) ?? 0) + l.disponible);
  const marcas = new Map<string, string[]>([...favor].map(([id, v]) => [id, [`A favor: ${formato(v)}`]]));
  for (const id of new Set(conReclamo)) marcas.set(id, ["Reclamo abierto", ...(marcas.get(id) ?? [])]);
  return marcas;
}
