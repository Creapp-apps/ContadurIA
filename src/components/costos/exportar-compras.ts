import type { FilaCompra, OrdenCompra } from "@/app/(app)/costos/compras-actions";

type Columna<T> = { titulo: string; ancho: number; formato?: string; valor: (f: T) => string | number | Date };
const PESOS = '"$"#,##0.00', CANT = "#,##0.###", FECHA = "dd/mm/yyyy";
// Medianoche UTC: Excel muestra el mismo día en cualquier zona horaria.
const dia = (iso: string) => new Date(iso.slice(0, 10) + "T00:00:00Z");

const comunes = <T extends FilaCompra | OrdenCompra>(): Columna<T>[] => [
  { titulo: "Recepción", ancho: 12, formato: FECHA, valor: (f) => dia(f.recepcion) },
  { titulo: "Orden N°", ancho: 9, valor: (f) => f.orden },
  { titulo: "Fecha del pedido", ancho: 14, formato: FECHA, valor: (f) => dia(f.fecha) },
  { titulo: "Proveedor", ancho: 28, valor: (f) => f.proveedor },
  { titulo: "CUIT", ancho: 15, valor: (f) => f.cuit },
];

const PRODUCTOS: Columna<FilaCompra>[] = [
  ...comunes<FilaCompra>(),
  { titulo: "Código", ancho: 10, valor: (f) => f.codigo },
  { titulo: "Producto", ancho: 36, valor: (f) => f.producto },
  { titulo: "Color", ancho: 12, valor: (f) => f.color },
  { titulo: "Cant. pedida", ancho: 12, formato: CANT, valor: (f) => f.pedida },
  { titulo: "Cant. recibida", ancho: 13, formato: CANT, valor: (f) => f.recibida },
  { titulo: "Diferencia", ancho: 11, formato: CANT, valor: (f) => Math.round((f.recibida - f.pedida) * 1000) / 1000 },
  { titulo: "Precio unit. (con IVA)", ancho: 19, formato: PESOS, valor: (f) => f.precio },
  { titulo: "IVA %", ancho: 8, valor: (f) => f.iva },
  { titulo: "Importe recibido", ancho: 16, formato: PESOS, valor: (f) => f.importe },
  { titulo: "Costo real unit.", ancho: 16, formato: PESOS, valor: (f) => f.costoUnitario },
  { titulo: "Costo real total", ancho: 16, formato: PESOS, valor: (f) => Math.round(f.costoUnitario * f.recibida * 100) / 100 },
];

const ORDENES: Columna<OrdenCompra>[] = [
  ...comunes<OrdenCompra>(),
  { titulo: "Mercadería", ancho: 15, formato: PESOS, valor: (f) => f.mercaderia },
  { titulo: "Envío", ancho: 12, formato: PESOS, valor: (f) => f.envio },
  { titulo: "Otros cargos", ancho: 13, formato: PESOS, valor: (f) => f.otros },
  { titulo: "Impuestos adic.", ancho: 15, formato: PESOS, valor: (f) => f.impuestos },
  { titulo: "Total pedido", ancho: 15, formato: PESOS, valor: (f) => f.totalPedido },
  { titulo: "Total recibido", ancho: 15, formato: PESOS, valor: (f) => f.totalRecibido },
];

export async function exportarCompras(filas: FilaCompra[], ordenes: OrdenCompra[]) {
  const { Workbook } = await import("exceljs");
  const wb = new Workbook();
  const hoja = <T,>(nombre: string, cols: Columna<T>[], datos: T[]) => {
    const ws = wb.addWorksheet(nombre);
    ws.columns = cols.map((c) => ({ header: c.titulo, width: c.ancho, style: c.formato ? { numFmt: c.formato } : {} }));
    datos.forEach((f) => ws.addRow(cols.map((c) => c.valor(f))));
    const cabecera = ws.getRow(1);
    cabecera.font = { bold: true };
    cabecera.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF3F3F3" } };
    ws.views = [{ state: "frozen", ySplit: 1 }];
    ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
  };
  hoja("Compras por producto", PRODUCTOS, filas);
  hoja("Órdenes", ORDENES, ordenes);
  const url = URL.createObjectURL(new Blob([await wb.xlsx.writeBuffer()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const a = document.createElement("a");
  a.href = url; a.download = `compras-${new Date().toLocaleDateString("en-CA")}.xlsx`; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
