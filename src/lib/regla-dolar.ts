/** Qué dólar usa cada proveedor que cotiza en US$. */
export const TIPOS_DOLAR = [["blue", "Blue (vendedor)"], ["oficial", "Oficial (vendedor)"], ["mep", "MEP (vendedor)"], ["acordado", "Valor acordado con el proveedor"]] as const;
export type TipoDolar = (typeof TIPOS_DOLAR)[number][0];
export type ReglaDolar = { tipo: TipoDolar; acordado: number | null };
/** Nombre de cada cotización en dolarapi y argentinadatos. */
export const CASA = { blue: "blue", oficial: "oficial", mep: "bolsa" } as const;
export type Casa = (typeof CASA)[keyof typeof CASA];

export function reglaDolar(p?: { dolar_tipo?: string | null; dolar_acordado?: number | string | null } | null): ReglaDolar {
  const tipo = TIPOS_DOLAR.find(([t]) => t === p?.dolar_tipo)?.[0] ?? "blue";
  return { tipo, acordado: tipo === "acordado" ? Number(p?.dolar_acordado) || null : null };
}

/** `venta`: la cotización de hoy del tipo elegido. El valor acordado no depende de ella. */
export const cotizacionDe = (r: ReglaDolar, venta: number | null) => (r.tipo === "acordado" ? r.acordado : venta);

export const nombreDolar = (r: ReglaDolar) => ({ blue: "dólar blue vendedor", oficial: "dólar oficial vendedor", mep: "dólar MEP vendedor", acordado: "dólar acordado" })[r.tipo];
