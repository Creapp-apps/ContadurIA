/** Órdenes de pago y comprobantes de cada pago. Todo sale de los datos ya cargados: no hay nada que numerar a mano. */
export type TipoChip = "pedido" | "factura" | "pago" | "recibo" | "devolucion";
export type Chip = { tipo: TipoChip; cuantos: number; faltan?: number };

/** «00003-02»: segundo pago de la orden 3. Cuenta también los anulados, así el número no cambia nunca. */
export function numeroOP(numeroPedido: number | null, pagosDelPedido: { id: string; created_at: string }[], pagoId: string) {
  const i = [...pagosDelPedido].sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id)).findIndex((p) => p.id === pagoId);
  return numeroPedido == null || i < 0 ? `S-${pagoId.slice(0, 8).toUpperCase()}` : `${String(numeroPedido).padStart(5, "0")}-${String(i + 1).padStart(2, "0")}`;
}

const pesos = (n: number) => "$" + n.toLocaleString("es-AR", { maximumFractionDigits: 2 });
const dia = (f: string) => f.split("-").reverse().join("/");

/** Lo leído del recibo contra lo cargado. Avisa; no cambia ningún importe. */
export function cotejarRecibo(leido: { total: number | null; fecha: string | null }, pago: { monto: number; fecha: string | null }, que = "el pago") {
  const avisos: string[] = [];
  if (leido.total == null) avisos.push("No se pudo leer el importe: revisalo a ojo.");
  else if (Math.abs(leido.total - pago.monto) > 1) avisos.push(`El comprobante dice ${pesos(leido.total)} y ${que} ${que.startsWith("la ") ? "cargada" : "cargado"} es de ${pesos(pago.monto)}.`);
  if (leido.fecha && pago.fecha && leido.fecha !== pago.fecha) avisos.push(`El comprobante es del ${dia(leido.fecha)} y ${que} figura el ${dia(pago.fecha)}.`);
  return avisos;
}

// El recibo queda ligado a su pago por la carpeta donde se guarda el archivo.
export const carpetaPago = (pagoId: string) => `pago-${pagoId}`;
export const pagoDeRuta = (ruta: string) => ruta.match(/\/pago-([0-9a-f-]{36})\//)?.[1] ?? null;

export function chipsDe({ pedido, facturas, pagos, conRecibo }: { pedido: boolean; facturas: number; pagos: string[]; conRecibo: Set<string> }): Chip[] {
  const recibos = pagos.filter((p) => conRecibo.has(p)).length;
  return [
    ...(pedido ? [{ tipo: "pedido" as const, cuantos: 1 }] : []),
    ...(facturas ? [{ tipo: "factura" as const, cuantos: facturas }] : []),
    ...(pagos.length ? [{ tipo: "pago" as const, cuantos: pagos.length }, { tipo: "recibo" as const, cuantos: recibos, faltan: pagos.length - recibos }] : []),
  ];
}

// Lo que nos devolvieron en plata también se respalda: el comprobante de la transferencia que mandaron.
export const carpetaDevolucion = (controlId: string) => `devolucion-${controlId}`;
export const devolucionDeRuta = (ruta: string) => ruta.match(/\/devolucion-([0-9a-f-]{36})\//)?.[1] ?? null;

/** Qué respalda cada renglón de la cuenta: la compra, su orden y factura; el pago, además la orden de pago y el recibo. */
export function chipsDeMovimiento(tipo: string, d: Parameters<typeof chipsDe>[0] & { comprobantes?: number }): Chip[] {
  if (tipo === "devolucion") return [{ tipo: "devolucion", cuantos: d.comprobantes ?? 0, faltan: d.comprobantes ? 0 : 1 }];
  return chipsDe(tipo === "compra" ? { ...d, pagos: [] } : d);
}
