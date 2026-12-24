const ars = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 });
export const formatARS = (n: number) => ars.format(n).replace(/\s/g, "");
export const formatMillones = (n: number) =>
  "$" + (n / 1_000_000).toLocaleString("es-AR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " M";
