/** El porcentaje es sobre el total de la compra, contando lo ya pagado. */
export function pctDe(monto: number, pagado: number, saldo: number) {
  const total = pagado + saldo;
  return total > 0 ? Math.min(100, ((pagado + monto) / total) * 100) : 0;
}

/** Cuánto pagar ahora para llegar a ese porcentaje. En pesos enteros, salvo el 100 %, que es el saldo exacto. */
export function montoDe(pct: number, pagado: number, saldo: number) {
  if (pct >= 100) return saldo;
  return Math.min(saldo, Math.max(0, Math.round(((pagado + saldo) * pct) / 100 - pagado)));
}
