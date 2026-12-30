/** Plata que no se recuperó de un reclamo cerrado, más el envío de devolución pagado por nosotros. */
export function perdidaDe(r: { estado: string | null; importe: number; devuelto: number | null; envio: number; flete?: number }) {
  // Lo perdido no llegó gratis: suma el flete que se pagó por traerlo.
  const mercaderia = r.estado === "perdida" ? r.importe + (r.flete ?? 0)
    // Sin monto cargado (cierres anteriores a este registro) se toma como devuelto completo.
    : r.estado === "reintegrado" ? Math.max(0, r.importe - (r.devuelto ?? r.importe)) : 0;
  return Math.round((mercaderia + r.envio) * 100) / 100;
}

/** El envío del pedido repartido en partes iguales por unidad recibida, igual que en el costo real. */
export function fletePorUnidad(envio: number, items: { cantidad: number | string; cantidad_recibida: number | string | null }[]) {
  const unidades = items.reduce((s, i) => s + Number(i.cantidad_recibida ?? i.cantidad), 0);
  return unidades > 0 ? envio / unidades : 0;
}
