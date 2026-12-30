import type { Empresa } from "@/components/control/control-view";
import { detalle, ESTADOS, nombreMes, porciento, type Resumen } from "@/lib/informes";
import { fechaLarga } from "@/lib/format";
import { formatPesos } from "@/lib/pesos";

export type Alcance = { empresa: Empresa; periodo: string; proveedor: string; hoy: string };
const n = (v: number) => v.toLocaleString("es-AR", { maximumFractionDigits: 3 });

type Celda = string | number | { pesos: number };
export type Tabla = { titulo: string; cabeza: string[]; filas: Celda[][] };
const $ = (v: number) => ({ pesos: v });

/** La glosa: un renglón por producto comprado, en orden de fecha. */
export const tablaDetalle = (r: Resumen): Tabla => ({ titulo: "Detalle por fecha", cabeza: ["Fecha", "N°", "Proveedor", "Producto", "Cantidad", "Precio s/IVA", "Mercadería", "IVA", "Envío", "Total"],
  filas: [...r.pedidos].sort((a, b) => a.p.fecha.localeCompare(b.p.fecha) || a.p.numero - b.p.numero).flatMap((d) => detalle(d).map((l) => [fechaLarga(d.p.fecha), d.p.numero, d.p.proveedor, l.producto, l.cantidad, $(l.unitario), $(l.neto), $(l.iva), $(l.envio), $(l.total)] as Celda[])) });

export type FilaValuada = { nombre: string; vendidas: number; costoSalidas: number; cantidad: number; unitario: number; valor: number };
export const tablaValuacion = (filas: FilaValuada[], metodo: string): Tabla => ({ titulo: `Valuación ${metodo}`.slice(0, 31), cabeza: ["Producto", "Salidas", "Costo de lo que salió", "En stock", "Costo unit.", "Valor del stock"],
  filas: [...filas.map((f) => [f.nombre, f.vendidas, $(f.costoSalidas), f.cantidad, $(f.unitario), $(f.valor)] as Celda[]),
    ["Total", filas.reduce((s, f) => s + f.vendidas, 0), $(filas.reduce((s, f) => s + f.costoSalidas, 0)), filas.reduce((s, f) => s + f.cantidad, 0), "", $(filas.reduce((s, f) => s + f.valor, 0))]] });

type Importe = { cantidad: number; valor: number };
export function tablaCMV(filas: { nombre: string; ei: Importe; compras: Importe; ef: Importe; cmv: Importe }[], total: Record<"ei" | "compras" | "ef" | "cmv", Importe>): Tabla {
  const fila = (nombre: string, f: Record<"ei" | "compras" | "ef" | "cmv", Importe>): Celda[] => [nombre, f.ei.cantidad, $(f.ei.valor), f.compras.cantidad, $(f.compras.valor), f.ef.cantidad, $(f.ef.valor), f.cmv.cantidad, $(f.cmv.valor)];
  return { titulo: "Costo mercadería vendida", cabeza: ["Producto", "Exist. inicial u.", "Exist. inicial $", "Compras u.", "Compras $", "Exist. final u.", "Exist. final $", "Vendido u.", "CMV $"], filas: [...filas.map((f) => fila(f.nombre, f)), fila("Total", total)] };
}

/** Las mismas tablas alimentan el PDF y el Excel. Cada celda numérica dice si es plata. */
export function tablasResumen(r: Resumen): Tabla[] {
  return [
    { titulo: "Resumen", cabeza: ["Concepto", "Valor"], filas: [
      ["Total comprado", $(r.total)], ["Mercadería sin IVA", $(r.neto)], ["IVA recuperable", $(r.iva)], ["IVA no recuperable (incluido en la mercadería)", $(r.ivaNoRec)], ["Envíos", $(r.envio)], ["Otros cargos e impuestos", $(r.otros)],
      ["Envío sobre mercadería", porciento(r.envioSobreMercaderia)], ["Pagado", $(r.pagado)], ["Pendiente de pago", $(r.pendiente)],
      ["Pedidos", r.pedidos.length], ["Unidades", r.unidades], ["Compra promedio", $(r.ticket)],
    ] as Celda[][] },
    { titulo: "Reclamos", cabeza: ["Concepto", "Valor"], filas: [
      ["Casos", r.reclamos.casos], ["Unidades falladas", r.reclamos.falladas], ["Unidades controladas", r.reclamos.controladas], ["Tasa de falla", porciento(r.reclamos.tasa)],
      ["Reclamo abierto", $(r.reclamos.abierto)], ["Repuesto por el proveedor", $(r.reclamos.repuesto)], ["Plata devuelta", $(r.reclamos.reintegrado)], ["Pérdida", $(r.reclamos.perdida)],
    ] as Celda[][] },
    { titulo: "Por mes", cabeza: ["Mes", "Pedidos", "Mercadería", "IVA", "Envío", "Otros", "Total"], filas: r.meses.map((m) => [nombreMes(m.mes), m.pedidos, $(m.neto), $(m.iva), $(m.envio), $(m.otros), $(m.total)] as Celda[]) },
    { titulo: "Por proveedor", cabeza: ["Proveedor", "Pedidos", "Total", "Envío", "Pendiente", "Unidades", "Falladas", "Pérdida"], filas: r.proveedores.map((p) => [p.proveedor, p.pedidos, $(p.total), $(p.envio), $(p.pendiente), p.unidades, p.falladas, $(p.perdido)] as Celda[]) },
    { titulo: "Por producto", cabeza: ["Producto", "Unidades", "Mercadería", "IVA", "Envío", "Último precio", "Costo real unit.", "Falladas"], filas: r.productos.map((p) => [p.producto, p.unidades, $(p.neto), $(p.iva), $(p.envio), $(p.ultimoPrecio), $(p.costoReal), p.falladas] as Celda[]) },
    { titulo: "Pedidos", cabeza: ["N°", "Fecha", "Proveedor", "Estado", "Mercadería", "IVA", "Envío", "Total", "Pendiente"], filas: r.pedidos.map((d) => [d.p.numero, fechaLarga(d.p.fecha), d.p.proveedor, ESTADOS[d.p.estado], $(d.neto), $(d.iva), $(d.envio), $(d.p.total), $(d.saldo)] as Celda[]) },
    tablaDetalle(r),
  ];
}
const nombre = (a: Alcance, ext: string) => `informe-de-compras-${a.hoy}.${ext}`;
const subtitulo = (a: Alcance) => `${a.periodo} · ${a.proveedor} · emitido el ${fechaLarga(a.hoy)}`;

export async function informePdf(tablas: Tabla[], a: Alcance) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ unit: "pt", format: "a4", orientation: "landscape" });
  const ancho = doc.internal.pageSize.getWidth(), alto = doc.internal.pageSize.getHeight(), m = 36;
  doc.setFillColor(28, 25, 23); doc.rect(0, 0, ancho, 78, "F");
  doc.setFillColor(194, 65, 12); doc.rect(0, 78, ancho, 4, "F");
  doc.setTextColor(255); doc.setFont("helvetica", "bold"); doc.setFontSize(18); doc.text(a.empresa.nombre, m, 38);
  doc.setFontSize(13); doc.text("INFORME DE COMPRAS", ancho - m, 38, { align: "right" });
  doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(200);
  doc.text([a.empresa.cuit && `CUIT ${a.empresa.cuit}`, a.empresa.domicilio].filter(Boolean).join("  ·  "), m, 58);
  doc.text(subtitulo(a), ancho - m, 58, { align: "right" });
  let y = 108;
  for (const t of tablas) {
    if (!t.filas.length) continue;
    if (y > alto - 110) { doc.addPage(); y = 50; }
    doc.setTextColor(0); doc.setFont("helvetica", "bold"); doc.setFontSize(12); doc.text(t.titulo, m, y);
    autoTable(doc, {
      startY: y + 8, margin: { left: m, right: m, bottom: 36 }, head: [t.cabeza],
      body: t.filas.map((f) => f.map((c) => (typeof c === "object" ? formatPesos(c.pesos) : typeof c === "number" ? n(c) : c))),
      styles: { fontSize: 8, cellPadding: 4 }, headStyles: { fillColor: [28, 25, 23] }, alternateRowStyles: { fillColor: [247, 246, 244] },
      didParseCell: (d) => { const c = d.section === "body" ? t.filas[d.row.index][d.column.index] : t.filas[0][d.column.index]; if (typeof c !== "string" || c.endsWith("%")) d.cell.styles.halign = "right"; },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 26;
  }
  const hojas = doc.getNumberOfPages();
  for (let p = 1; p <= hojas; p++) { doc.setPage(p); doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(150); doc.text(`Página ${p} de ${hojas}`, ancho - m, alto - 16, { align: "right" }); }
  doc.save(nombre(a, "pdf"));
}

export async function informeExcel(tablas: Tabla[], a: Alcance) {
  const ExcelJS = (await import("exceljs")).default;
  const libro = new ExcelJS.Workbook();
  for (const t of tablas) {
    const h = libro.addWorksheet(t.titulo, { views: [{ state: "frozen", ySplit: 3 }] });
    h.addRow([`${a.empresa.nombre} · ${t.titulo}`]).font = { bold: true, size: 14 };
    h.addRow([subtitulo(a)]).font = { color: { argb: "FF777777" } };
    const cab = h.addRow(t.cabeza);
    cab.eachCell((c) => { c.font = { bold: true, color: { argb: "FFFFFFFF" } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1C1917" } }; });
    for (const f of t.filas) {
      const fila = h.addRow(f.map((c) => (typeof c === "object" ? c.pesos : c)));
      f.forEach((c, i) => { if (typeof c === "object") fila.getCell(i + 1).numFmt = '"$"#,##0.00'; });
    }
    t.cabeza.forEach((c, i) => { h.getColumn(i + 1).width = i === 0 ? 28 : Math.max(14, c.length + 4); });
  }
  const url = URL.createObjectURL(new Blob([await libro.xlsx.writeBuffer()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  Object.assign(document.createElement("a"), { href: url, download: nombre(a, "xlsx") }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
