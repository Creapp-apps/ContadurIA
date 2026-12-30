/** Lo que dice el papel del transporte. */
export type DatosDespacho = { fecha: string | null; bultos: number | null; costo: number | null; transporte: string | null; guia: string | null };
/** Lo guardado en el pedido: lo confirmado por la persona y, aparte, lo que leyó la IA (para ajustar el reconocimiento). */
export type ComprobanteDespacho = DatosDespacho & { leido: DatosDespacho | null };
export const SIN_DATOS: DatosDespacho = { fecha: null, bultos: null, costo: null, transporte: null, guia: null };

/** Descarta lo que no sirve de una lectura: fechas inexistentes, números negativos, textos vacíos. */
export function limpiarDespacho(d: Partial<Record<keyof DatosDespacho, unknown>>): DatosDespacho {
  const texto = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 80) : null);
  const numero = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);
  // Fecha que exista de verdad: "2026-02-30" se corre a marzo y "2026-13-01" ni siquiera es una fecha.
  const dia = typeof d.fecha === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d.fecha) ? new Date(`${d.fecha}T00:00:00Z`) : null;
  const f = dia && !Number.isNaN(dia.getTime()) && dia.toISOString().startsWith(d.fecha as string) ? (d.fecha as string) : null;
  const bultos = numero(d.bultos), costo = numero(d.costo);
  return { fecha: f, bultos: bultos == null ? null : Math.round(bultos), costo: costo == null ? null : Math.round(costo * 100) / 100, transporte: texto(d.transporte), guia: texto(d.guia) };
}
