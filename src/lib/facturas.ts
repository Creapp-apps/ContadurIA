// Comprobantes que emite un proveedor y cuáles sirven como factura ante ARCA.
export const EMITE = [["factura_a", "Factura A"], ["factura_c", "Factura C"], ["factura_x", "Factura X"], ["ninguno", "No emite factura"]] as const;
export const FACTURAS_LEGALES = ["factura_a", "factura_b", "factura_c", "factura_m"];
export const sinFacturaLegal = (emite: string | null) => emite === "factura_x" || emite === "ninguno";
