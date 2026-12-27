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

export type ComprobanteLeido = {
  emisor: { nombre: string | null; cuit: string | null; condicion_iva: string | null; direccion: string | null };
  tipo: TipoComprobante;
  punto_venta: number | null; numero: number | null;
  fecha: string | null; fecha_vencimiento: string | null; cae: string | null;
  neto: number | null; iva: number | null; percepciones: number | null; otros: number | null; total: number | null;
  items: { codigo: string | null; descripcion: string; cantidad: number | null; unidad: string | null; precio_unitario: number | null; alicuota_iva: number | null; importe: number | null }[];
};
