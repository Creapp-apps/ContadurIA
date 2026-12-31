// Condición de pago del proveedor y cómo se reparte en vencimientos.
export const CONTADO = "Contado";
export const CUENTA_CORRIENTE = "Cuenta corriente (pago a plazo)";
export const BASES = ["Emisión de factura", "Recepción de mercadería", "Fecha del pedido"] as const;
export const MEDIOS = ["Transferencia", "Cheque", "eCheq", "Efectivo", "Tarjeta", "Otro"] as const;
/** Se guardan junto a los campos propios, con un nombre que ningún campo creado puede tener. */
export const CLAVE_VENCIMIENTOS = "__vencimientos";

export type Vencimiento = { porcentaje: number; dias: number; desde: string };

export const totalDe = (v: { porcentaje: number }[]) => Math.round(v.reduce((s, x) => s + (x.porcentaje || 0), 0) * 100) / 100;

export function errorVencimientos(v: Vencimiento[]): string | null {
  if (!v.length) return "Agregá al menos un vencimiento.";
  if (v.some((x) => !(x.porcentaje > 0))) return "Cada vencimiento necesita un porcentaje mayor a cero.";
  if (v.some((x) => !Number.isInteger(x.dias) || x.dias < 0)) return "Cada vencimiento necesita un plazo en días (0 o más).";
  if (totalDe(v) !== 100) return `Los porcentajes tienen que sumar 100 % (van ${totalDe(v).toLocaleString("es-AR")} %).`;
  return null;
}

export function leerVencimientos(json: unknown): Vencimiento[] {
  let v = json;
  if (typeof v === "string") { try { v = JSON.parse(v); } catch { return []; } }
  if (!Array.isArray(v)) return [];
  return v.slice(0, 24).map((x) => ({ porcentaje: Number(x?.porcentaje), dias: x?.dias === "" || x?.dias == null ? NaN : Number(x.dias), desde: (BASES as readonly string[]).includes(x?.desde) ? String(x.desde) : BASES[0] }));
}

/** Lo que venía escrito a mano (o leído de una factura) se reconoce si es claro. */
export function normalizarCondicion(t: string | null | undefined) {
  const s = (t ?? "").trim();
  if (/^(al )?contado$/i.test(s)) return CONTADO;
  if (/^(cuenta corriente|cta\.? ?cte\.?)/i.test(s)) return CUENTA_CORRIENTE;
  return s;
}

export const resumenVencimientos = (v: Vencimiento[]) => v.map((x) => `${x.porcentaje.toLocaleString("es-AR")} % a ${x.dias} días de ${x.desde.toLowerCase()}`).join(" · ");
