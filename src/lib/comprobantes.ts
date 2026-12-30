export const TIPOS_COMPROBANTE = [
  ["factura_a", "Factura A"], ["factura_b", "Factura B"], ["factura_c", "Factura C"], ["factura_m", "Factura M"],
  ["factura_x", "Factura X"], ["presupuesto", "Presupuesto"], ["nota_credito", "Nota de crédito"],
  ["nota_debito", "Nota de débito"], ["remito", "Remito"], ["ticket", "Ticket"], ["otro", "Otro"],
] as const;
export type TipoComprobante = (typeof TIPOS_COMPROBANTE)[number][0];

export const nombreComprobante = (tipo: string, pv: number | null, numero: number | null) => {
  const t = TIPOS_COMPROBANTE.find(([k]) => k === tipo)?.[1] ?? "Comprobante";
  return numero == null ? t : `${t} ${String(pv ?? 0).padStart(4, "0")}-${String(numero).padStart(8, "0")}`;
};
/** Categoría con la que se archiva la foto en el legajo del proveedor. */
export const categoriaDocumento = (tipo: string) =>
  tipo.startsWith("factura") || tipo === "ticket" ? "factura" : tipo === "nota_credito" ? "nota_credito" : tipo === "remito" ? "remito" : "otro";

/** ¿El comprobante está dirigido a la empresa? Acepta el DNI contenido en su CUIT (facturas a consumidor final). */
export type ControlReceptor = "coincide" | "no_coincide" | "sin_dato" | "sin_cuit_empresa";
export function controlReceptor(receptor: string | null, empresa: string | null): ControlReceptor {
  const e = empresa?.replace(/\D/g, "") ?? "", r = receptor?.replace(/\D/g, "") ?? "";
  if (e.length !== 11) return "sin_cuit_empresa";
  if (r.length < 7) return "sin_dato";
  return r === e || (r.length <= 8 && Number(r) === Number(e.slice(2, 10))) ? "coincide" : "no_coincide";
}

/** ¿Se está cargando en un proveedor con otro CUIT que el de quien emitió? Sin alguno de los dos no se puede saber. */
export function otroEmisor(emisor: string | null, proveedor: string | null) {
  const e = emisor?.replace(/\D/g, "") ?? "", p = proveedor?.replace(/\D/g, "") ?? "";
  return e.length === 11 && p.length === 11 && e !== p;
}

export type ComprobanteLeido = {
  emisor: {
    nombre: string | null; cuit: string | null; condicion_iva: string | null; direccion: string | null;
    telefono?: string | null; email?: string | null; pagina_web?: string | null; ciudad?: string | null; provincia?: string | null; codigo_postal?: string | null; condicion_venta?: string | null;
  };
  receptor: { nombre: string | null; cuit: string | null };
  tipo: TipoComprobante;
  punto_venta: number | null; numero: number | null;
  fecha: string | null; fecha_vencimiento: string | null; cae: string | null;
  neto: number | null; iva: number | null; percepciones: number | null; otros: number | null; total: number | null;
  items: { codigo: string | null; descripcion: string; cantidad: number | null; unidad: string | null; precio_unitario: number | null; alicuota_iva: number | null; importe: number | null }[];
};
