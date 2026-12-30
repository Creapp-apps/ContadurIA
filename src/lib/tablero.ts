/** Recibidos que muestra el tablero: los últimos `ultimos` y todos los que todavía piden algo (pago o control). Vienen ordenados del más nuevo al más viejo. */
export const recibidosVisibles = <T>(pedidos: T[], pendiente: (p: T) => boolean, ultimos: number) => pedidos.filter((p, i) => i < ultimos || pendiente(p));
