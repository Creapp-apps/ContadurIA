/** Qué impide guardar. Un botón nunca queda bloqueado sin decir por qué. */
export type CampoCierre = "cantidad" | "monto" | "medio" | "destino" | "paga" | "envio";
type Cierre = { repuesto: boolean; plata: boolean; devuelvo: boolean; cantidad: number; unidades: number; destino: string | null; paga: string | null; monto: number; medio: string | null; envio: number };

/** En el mismo orden en que aparecen en el formulario. */
export function faltaCierre(d: Cierre): { campo: CampoCierre; texto: string }[] {
  const f: { campo: CampoCierre; texto: string }[] = [];
  const falta = (campo: CampoCierre, texto: string) => f.push({ campo, texto });
  if (d.plata && !(d.monto > 0)) falta("monto", "Cargar cuánto te devolvieron");
  if (d.plata && !d.medio) falta("medio", "Elegir cómo te devolvieron la plata");
  if (d.repuesto && !(d.cantidad > 0 && d.cantidad <= d.unidades)) falta("cantidad", `Cargar cuántas llegaron bien (entre 1 y ${d.unidades})`);
  if (!d.destino) falta("destino", "Elegir qué pasó con el producto");
  if (d.devuelvo && !d.paga) falta("paga", "Elegir quién paga el envío de la devolución");
  if (d.devuelvo && d.paga === "yo" && !(d.envio > 0)) falta("envio", "Cargar el costo del envío");
  return f;
}

export function faltaCorreccion(d: { filasCompletas: boolean; ninguna: boolean; largo: number; pasan: boolean; cambio: boolean }) {
  if (d.pasan) return "No puede haber más fallas que unidades recibidas.";
  if (!d.ninguna && !d.filasCompletas) return "Completá la cantidad y el motivo en cada fila.";
  if (!d.ninguna && d.largo > 300) return "El detalle es muy largo: acortá los motivos.";
  return d.cambio ? null : "No cambiaste nada todavía.";
}
