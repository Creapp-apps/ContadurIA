import { CONDICIONES_SIN_DISCRIMINAR } from "./campos";
import { sinFacturaLegal } from "./facturas";

/** Regla de IVA de un proveedor, según su condición y sus campos «habituales». */
export type ReglaIva = { siempreIncluido: boolean; incluidoPorDefecto: boolean | null; alicuota: number };
type ProveedorIva = { condicion_iva: string | null; campos_extra: unknown; emite?: string | null };
type PrecioIva = { precio: number; incluye_iva: boolean | null; iva_alicuota: number | null };

export const REGLA_SIN_DATOS: ReglaIva = { siempreIncluido: false, incluidoPorDefecto: null, alicuota: 21 };

export function reglaIva(p: ProveedorIva): ReglaIva {
  const extra = (p.campos_extra ?? {}) as Record<string, unknown>;
  const modalidad = String(extra.modalidad_habitual_de_precios ?? "").toLowerCase();
  const texto = String(extra.alicuota_habitual_de_iva ?? "");
  const numero = Number(texto.replace("%", "").replace(",", ".").trim());
  return {
    // Monotributo, exento, consumidor final y quien no da factura válida no discriminan IVA: su precio ya es el final.
    siempreIncluido: sinFacturaLegal(p.emite ?? null) || CONDICIONES_SIN_DISCRIMINAR.includes(p.condicion_iva ?? ""),
    incluidoPorDefecto: modalidad.startsWith("con iva") ? true : modalidad.startsWith("sin iva") ? false : null,
    alicuota: texto.toLowerCase() === "exento" ? 0 : texto && Number.isFinite(numero) ? numero : 21,
  };
}

/** `incluido: null` = nadie lo confirmó todavía. */
export function estadoIva(p: Pick<PrecioIva, "incluye_iva" | "iva_alicuota">, r: ReglaIva) {
  return {
    incluido: r.siempreIncluido ? true : p.incluye_iva ?? r.incluidoPorDefecto,
    alicuota: p.iva_alicuota == null ? r.alicuota : Number(p.iva_alicuota),
  };
}

/** ¿La carga cambia el IVA que hoy rige para ese precio? Se compara el efectivo: null en la base = hereda la ficha. */
export function cambiaIva(antes: Pick<PrecioIva, "incluye_iva" | "iva_alicuota">, nuevo: Pick<PrecioIva, "incluye_iva" | "iva_alicuota">, r: ReglaIva) {
  if (nuevo.incluye_iva == null) return false;
  const a = estadoIva(antes, r), b = estadoIva(nuevo, r);
  return a.incluido !== b.incluido || a.alicuota !== b.alicuota;
}

const centavos = (n: number) => Math.round(n * 100) / 100;
/** El pedido se ve y se carga sin IVA, pero se guarda con IVA: estas dos convierten en cada sentido. */
export const conIva = (neto: number, alicuota: number) => centavos((neto * (100 + alicuota)) / 100);
export const sinIva = (bruto: number, alicuota: number) => centavos((bruto * 100) / (100 + alicuota));

/** Precio de lista con IVA incluido. Sin confirmar se toma tal cual. */
export function precioFinal(p: PrecioIva, r: ReglaIva) {
  const { incluido, alicuota } = estadoIva(p, r);
  return incluido === false ? Math.round(Number(p.precio) * (100 + alicuota)) / 100 : Number(p.precio);
}

// Un solo control en pantalla: "" sin confirmar, "inc" incluido, o la alícuota que hay que sumar.
export const OPCIONES_IVA = [["inc", "IVA incluido"], ["21", "+ IVA 21%"], ["10.5", "+ IVA 10,5%"], ["27", "+ IVA 27%"]] as const;
export const codigoIva = (incluido: boolean | null, alicuota: number) => (incluido == null ? "" : incluido || alicuota === 0 ? "inc" : String(alicuota));
export const deCodigoIva = (c: string) =>
  c === "" ? { incluye_iva: null, iva_alicuota: null } : c === "inc" ? { incluye_iva: true, iva_alicuota: null } : { incluye_iva: false, iva_alicuota: Number(c) };
