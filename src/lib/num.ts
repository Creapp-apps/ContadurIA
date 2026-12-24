// Acepta "1.234,56", "1234,56" y "1234.56".
export function parseNum(v: string): number {
  const s = v.trim().replace(/\s/g, "");
  if (!s) return 0;
  const n = s.includes(",") ? Number(s.replace(/\./g, "").replace(",", ".")) : Number(s);
  return Number.isFinite(n) ? n : NaN;
}
