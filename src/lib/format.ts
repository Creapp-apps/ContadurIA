const ars = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 });
export const formatARS = (n: number) => ars.format(n).replace(/\s/g, "");
export const formatMillones = (n: number) =>
  "$" + (n / 1_000_000).toLocaleString("es-AR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " M";

export const formatNum = (n: number, d = 0) => n.toLocaleString("es-AR", { minimumFractionDigits: d, maximumFractionDigits: d });
export const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
// "2026-12-24" -> "24 dic" (sin objetos Date para evitar desfases de zona horaria)
export function fechaCorta(iso: string | null | undefined) {
  if (!iso) return "—";
  const [, m, d] = iso.slice(0, 10).split("-");
  return `${d} ${MESES[Number(m) - 1]}`;
}
export function fechaLarga(iso: string | null | undefined) {
  if (!iso) return "—";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d} ${MESES[Number(m) - 1]} ${y}`;
}
export const mesLabel = (iso: string) => { const [y, m] = iso.split("-"); return `${MESES[Number(m) - 1]} ${y.slice(2)}`; };
