import type { Fila } from "@/components/proveedores/proveedores-view";

const COLUMNAS: { titulo: string; ancho: number; valor: (f: Fila) => string | number }[] = [
  { titulo: "Cód.", ancho: 8, valor: (f) => String(f.codigo).padStart(5, "0") },
  { titulo: "Proveedor", ancho: 30, valor: (f) => f.nombre },
  { titulo: "Rubro", ancho: 18, valor: (f) => f.rubro ?? "" },
  { titulo: "Contacto", ancho: 24, valor: (f) => f.nombre_contacto ?? "" },
  { titulo: "CUIT", ancho: 15, valor: (f) => f.cuit ?? "" },
  { titulo: "Email", ancho: 28, valor: (f) => f.email ?? "" },
  { titulo: "Teléfono", ancho: 16, valor: (f) => f.telefono ?? "" },
  { titulo: "Condición de pago", ancho: 18, valor: (f) => f.condicion_pago ?? "" },
  { titulo: "Plazo de pago (días)", ancho: 12, valor: (f) => f.plazo_pago_dias ?? "" },
  { titulo: "Deuda ($)", ancho: 14, valor: (f) => f.deuda },
  { titulo: "Estado", ancho: 10, valor: (f) => (f.estado === "activo" ? "Activo" : "Inactivo") },
];

const nombreArchivo = (ext: string) => `proveedores-${new Date().toISOString().slice(0, 10)}.${ext}`;

function descargar(blob: Blob, nombre: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = nombre; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function exportarExcel(filas: Fila[]) {
  const { Workbook } = await import("exceljs");
  const wb = new Workbook();
  const ws = wb.addWorksheet("Proveedores");
  ws.columns = COLUMNAS.map((c) => ({ header: c.titulo, width: c.ancho }));
  filas.forEach((f) => ws.addRow(COLUMNAS.map((c) => c.valor(f))));
  const cabecera = ws.getRow(1);
  cabecera.font = { bold: true };
  cabecera.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF3F3F3" } };
  ws.getColumn(10).numFmt = '"$"#,##0.00';
  ws.views = [{ state: "frozen", ySplit: 1 }];
  const buf = await wb.xlsx.writeBuffer();
  descargar(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), nombreArchivo("xlsx"));
}

export async function exportarPdf(filas: Fila[]) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  doc.setFontSize(16);
  doc.text("Proveedores", 40, 40);
  doc.setFontSize(9); doc.setTextColor(120);
  doc.text(`${filas.length} proveedores · ${new Date().toLocaleDateString("es-AR")}`, 40, 56);
  const ars = (n: number) => (n > 0 ? "$" + n.toLocaleString("es-AR", { maximumFractionDigits: 2 }) : "—");
  const cols = COLUMNAS.filter((c) => c.titulo !== "Plazo de pago (días)");
  autoTable(doc, {
    startY: 70,
    head: [cols.map((c) => c.titulo)],
    body: filas.map((f) => cols.map((c) => (c.titulo === "Deuda ($)" ? ars(f.deuda) : String(c.valor(f))))),
    styles: { fontSize: 8, cellPadding: 4 },
    headStyles: { fillColor: [28, 25, 23] },
    columnStyles: { [cols.findIndex((c) => c.titulo === "Deuda ($)")]: { halign: "right" } },
  });
  doc.save(nombreArchivo("pdf"));
}
