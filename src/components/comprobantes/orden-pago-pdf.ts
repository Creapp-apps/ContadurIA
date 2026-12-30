import type { Legajo, PagoDoc } from "@/app/(app)/cuentas/comprobantes";
import { fechaLarga } from "@/lib/format";
import { formatPesos } from "@/lib/pesos";

export async function armarOrdenPago(l: Legajo, p: PagoDoc) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const ancho = doc.internal.pageSize.getWidth(), m = 40;

  doc.setFontSize(16); doc.text("ORDEN DE PAGO", ancho - m, 46, { align: "right" });
  doc.setFontSize(10); doc.text([`N° ${p.numero}`, `Fecha: ${p.fecha ? fechaLarga(p.fecha) : "-"}`], ancho - m, 64, { align: "right" });
  doc.setFontSize(13); doc.text(l.empresa.nombre, m, 46);
  doc.setFontSize(9); doc.setTextColor(90); if (l.empresa.cuit) doc.text(`CUIT ${l.empresa.cuit}`, m, 62);
  doc.setDrawColor(220); doc.line(m, 100, ancho - m, 100);
  doc.text("PAGADO A", m, 118);
  doc.setFontSize(11); doc.setTextColor(0); doc.text(l.proveedor.nombre, m, 134);
  doc.setFontSize(9); doc.setTextColor(90); if (l.proveedor.cuit) doc.text(`CUIT ${l.proveedor.cuit}`, m, 148);

  autoTable(doc, {
    startY: 166, margin: { left: m, right: m }, theme: "grid",
    styles: { fontSize: 10, cellPadding: 7 },
    columnStyles: { 0: { fontStyle: "bold", cellWidth: 150 } },
    body: [
      ["Factura", l.facturas.map((f) => `${f.nombre} (${formatPesos(f.total)})`).join("\n") || "Sin factura cargada todavía"],
      ["Orden de pedido", l.pedido ? `N° ${String(l.pedido.numero).padStart(5, "0")}` : "Sin orden"],
      ["Forma de pago", p.forma],
      ...(p.cotizacion ? [["Cotización del dólar", formatPesos(p.cotizacion)]] : []),
      ["Importe pagado", formatPesos(p.monto)],
    ],
  });
  const y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
  if (p.anulado) { doc.setFontSize(48); doc.setTextColor(192, 57, 43); doc.text("ANULADA", ancho / 2, y + 90, { align: "center" }); }
  doc.setFontSize(9); doc.setTextColor(90); doc.text("Documento interno de respaldo. No válido como factura ni como recibo.", m, y + (p.anulado ? 130 : 30));
  return doc;
}
