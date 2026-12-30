/** De qué compra es la factura que se está cargando: la única que coincide en importe, o la única que la espera. */
export function sugerirCompra(compras: { id: string; falta: number }[], total: number | null) {
  const iguales = total == null ? [] : compras.filter((c) => Math.abs(c.falta - total) <= 1);
  return iguales.length === 1 ? iguales[0].id : compras.length === 1 ? compras[0].id : "";
}
