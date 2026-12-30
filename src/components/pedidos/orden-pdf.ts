import type { OrdenImprimible } from "@/app/(app)/pedidos/actions";
import { leyendaDolar } from "@/lib/orden-texto";
import { fechaLarga } from "@/lib/format";
import { formatPesos } from "@/lib/pesos";
import { formatUsd } from "@/lib/use-dolar";

export async function descargarOrden(o: OrdenImprimible) {
  const doc = await armarOrden(o);
  doc.save(`orden-de-pedido-${String(o.numero).padStart(5, "0")}.pdf`);
}

export async function armarOrden(o: OrdenImprimible) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const ancho = doc.internal.pageSize.getWidth(), alto = doc.internal.pageSize.getHeight(), m = 40;
  const numero = String(o.numero).padStart(5, "0");

  doc.setFontSize(16); doc.text("ORDEN DE PEDIDO", ancho - m, 46, { align: "right" });
  doc.setFontSize(10); doc.text([`N° ${numero}`, `Fecha: ${fechaLarga(o.fecha)}`], ancho - m, 64, { align: "right" });

  const bloque = (x: number, y: number, lineas: (string | null)[]) => {
    const texto = lineas.filter(Boolean).flatMap((l) => doc.splitTextToSize(l!, 250) as string[]);
    doc.text(texto, x, y);
    return y + texto.length * 12;
  };
  doc.setFontSize(13);
  let y = bloque(m, 46, [o.empresa.nombre]) + 4;
  doc.setFontSize(9); doc.setTextColor(90);
  y = bloque(m, y, [o.empresa.cuit && `CUIT ${o.empresa.cuit}`, o.empresa.domicilio, o.empresa.telefono && `Tel. ${o.empresa.telefono}`]);
  y = Math.max(y, 96) + 8;
  doc.setDrawColor(220); doc.line(m, y, ancho - m, y);
  doc.text("PROVEEDOR", m, y + 16);
  doc.setFontSize(11); doc.setTextColor(0);
  y = bloque(m, y + 32, [o.proveedor.nombre]);
  doc.setFontSize(9); doc.setTextColor(90);
  y = bloque(m, y, [o.proveedor.cuit && `CUIT ${o.proveedor.cuit}`, o.proveedor.direccion, [o.proveedor.telefono, o.proveedor.email].filter(Boolean).join(" · ") || null]);
  doc.setTextColor(0);

  const usd = o.moneda === "USD";
  const mercaderia = usd ? formatUsd : formatPesos;
  const conColor = o.items.some((i) => i.color);
  autoTable(doc, {
    startY: y + 10,
    margin: { left: m, right: m },
    head: [["Código", "Producto", ...(conColor ? ["Color"] : []), "Cantidad", "Precio unitario", "Subtotal"]],
    body: o.items.map((i) => [i.codigo || "-", i.descripcion, ...(conColor ? [i.color || "-"] : []), i.cantidad.toLocaleString("es-AR"), mercaderia(i.precio), mercaderia(i.subtotal)]),
    styles: { fontSize: 9, cellPadding: 5 },
    headStyles: { fillColor: [28, 25, 23] },
    // Cantidades e importes a la derecha, también sus títulos.
    didParseCell: (d) => { if (d.column.index >= (conColor ? 3 : 2)) d.cell.styles.halign = "right"; },
  });

  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 18;
  const totales: [string, number][] = [["Mercadería", o.subtotal], ["IVA", o.iva], ["Envío", o.envio], ["Otros cargos", o.otros], ["Impuestos adicionales", o.impuestos]];
  if (y > alto - 160) { doc.addPage(); y = 50; }
  const enDolares = (l: string) => usd && (l === "Mercadería" || l === "IVA");
  for (const [l, v] of totales.filter(([l, v]) => l === "Mercadería" || v > 0)) { doc.text(l, ancho - 220, y); doc.text(enDolares(l) ? formatUsd(v) : formatPesos(v), ancho - m, y, { align: "right" }); y += 15; }
  doc.setFontSize(12); y += 4;
  const enPesos = o.envio + o.otros + o.impuestos;
  doc.text("TOTAL", ancho - 220, y); doc.text(usd ? formatUsd(o.total) + (enPesos > 0 ? ` + ${formatPesos(enPesos)}` : "") : formatPesos(o.total), ancho - m, y, { align: "right" });
  doc.setFontSize(9); doc.setTextColor(90);
  bloque(m, y + 30, [o.iva > 0 ? "Precios sin IVA." : "Precios finales.", usd ? leyendaDolar(o.dolar) : null, o.observaciones && `Observaciones: ${o.observaciones}`, "Por favor, confirmar precios y disponibilidad. Documento no válido como factura."]);
  return doc;
}
