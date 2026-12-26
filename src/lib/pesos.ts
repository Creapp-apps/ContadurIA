/** "$1.234,5" → 1234.5 (los puntos son miles, la coma es el decimal). */
export const parsePesos = (v: string) => { const n = Number(v.replace(/[$\s]/g, "").replace(/\./g, "").replace(",", ".")); return Number.isFinite(n) ? n : NaN; };
/** 1234.5 → "$1.234,5" */
export const formatPesos = (n: number) => "$" + n.toLocaleString("es-AR", { maximumFractionDigits: 2 });
