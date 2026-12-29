/** Hoy en Argentina, como AAAA-MM-DD. */
export const hoyAR = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Argentina/Buenos_Aires" });
export const diasEntre = (desde: string, hasta: string) => Math.round((Date.parse(hasta) - Date.parse(desde)) / 86_400_000);
export const enDias = (n: number) => (n === 0 ? "hoy" : n === 1 ? "1 día" : `${n} días`);
/** Primer día que se puede elegir: nada pasa antes del pedido. Nunca posterior a hoy, para no dejar el calendario sin días. */
export const desdeElPedido = (pedido: string) => (pedido > hoyAR() ? hoyAR() : pedido);
