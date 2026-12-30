/** De lo que la IA leyó en una nota de crédito a lo que se guarda, con el importe ya revisado por la persona. */
export type Lectura = { tipo: string; punto_venta: number | null; numero: number | null; fecha: string | null; total: number | null } | null;

export function notaDeLectura(leido: Lectura, proveedorId: string, total: number, hoy: string) {
  return {
    proveedor_id: proveedorId,
    proveedor: { nombre: "", cuit: "", condicion_iva: "" as const, direccion: "" },
    comprobante: {
      tipo: "nota_credito" as const, punto_venta: leido?.punto_venta ?? null, numero: leido?.numero ?? null, fecha: leido?.fecha ?? hoy, fecha_vencimiento: null,
      cae: "", observaciones: "", neto: null, iva: null, percepciones: null, otros: null, total,
    },
    items: [],
    generar_deuda: false,
  };
}

const pesos = (n: number) => "$" + n.toLocaleString("es-AR", { maximumFractionDigits: 2 });

export function avisosDeNota(leido: Lectura, devuelto: number) {
  if (leido?.total == null) return ["No se pudo leer el importe: cargalo a mano."];
  return [
    ...(leido.tipo !== "nota_credito" ? ["El archivo no parece una nota de crédito: revisalo antes de aplicarlo."] : []),
    ...(Math.abs(leido.total - devuelto) > 1 ? [`Dice ${pesos(leido.total)} y la devolución registrada es de ${pesos(devuelto)}.`] : []),
  ];
}
