/** Plata que no se recuperó de un reclamo cerrado, más el envío de devolución pagado por nosotros. */
export function perdidaDe(r: { estado: string | null; importe: number; devuelto: number | null; envio: number }) {
  const mercaderia = r.estado === "perdida" ? r.importe
    // Sin monto cargado (cierres anteriores a este registro) se toma como devuelto completo.
    : r.estado === "reintegrado" ? Math.max(0, r.importe - (r.devuelto ?? r.importe)) : 0;
  return Math.round((mercaderia + r.envio) * 100) / 100;
}
