import { jsPDF } from "jspdf";
import { fechaLarga } from "@/lib/format";
import type { Empresa } from "./control-view";
import { formatPesos } from "@/lib/pesos";

export type Foto = { id: string; url: string; ancho: number; alto: number };
export type Informe = {
  empresa: Empresa; proveedor: string; fecha: string; pedido: "cambio" | "reintegro"; comentario: string;
  items: { numero: number; producto: string; color: string | null; cantidad: number; motivo: string; importe: number; fotos: Foto[] }[];
};

const nro = (n: number) => String(n).padStart(5, "0");
export const nombreInforme = (i: Informe) => `reclamo-${i.proveedor.toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-${i.fecha}.pdf`;

/** Hoja de reclamo: cada producto con su falla y sus fotos. */
export function armarInforme(i: Informe): jsPDF {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const ancho = doc.internal.pageSize.getWidth(), alto = doc.internal.pageSize.getHeight(), m = 40, util = ancho - m * 2;
  let y = 50;
  const lugar = (h: number) => { if (y + h > alto - m) { doc.addPage(); y = 50; } };
  const parrafo = (texto: string, tam = 10, gris = 0) => {
    doc.setFontSize(tam); doc.setTextColor(gris);
    for (const l of doc.splitTextToSize(texto, util) as string[]) { lugar(tam + 4); doc.text(l, m, y); y += tam + 4; }
  };

  // Encabezado con la marca de la empresa.
  const NARANJA = [194, 65, 12] as const;
  doc.setFillColor(28, 25, 23); doc.rect(0, 0, ancho, 96, "F");
  doc.setFillColor(...NARANJA); doc.rect(0, 96, ancho, 4, "F");
  doc.setTextColor(255); doc.setFont("helvetica", "bold"); doc.setFontSize(20); doc.text(i.empresa.nombre, m, 46, { maxWidth: util - 190 });
  doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(200);
  doc.text([i.empresa.cuit && `CUIT ${i.empresa.cuit}`, i.empresa.domicilio, i.empresa.telefono && `Tel. ${i.empresa.telefono}`].filter(Boolean).join("  ·  "), m, 70, { maxWidth: util - 190 });
  doc.setTextColor(255); doc.setFont("helvetica", "bold"); doc.setFontSize(13); doc.text("HOJA DE RECLAMO", ancho - m, 46, { align: "right" });
  doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(200); doc.text(fechaLarga(i.fecha), ancho - m, 64, { align: "right" });
  y = 128;
  parrafo("PARA", 8, 130); doc.setFont("helvetica", "bold"); parrafo(i.proveedor, 13); doc.setFont("helvetica", "normal"); y += 8;
  // Qué se pide, destacado.
  doc.setFillColor(255, 237, 213); doc.roundedRect(m, y, util, 30, 6, 6, "F");
  doc.setFont("helvetica", "bold"); doc.setFontSize(11); doc.setTextColor(154, 52, 18);
  doc.text(i.pedido === "cambio" ? "Solicitamos el CAMBIO de los productos detallados." : "Solicitamos la DEVOLUCIÓN DEL DINERO de los productos detallados.", m + 12, y + 19);
  doc.setFont("helvetica", "normal"); y += 48;
  if (i.comentario.trim()) { parrafo(i.comentario.trim(), 10, 60); y += 8; }

  i.items.forEach((it, k) => {
    lugar(70);
    parrafo(`${k + 1}. ${it.cantidad.toLocaleString("es-AR")} × ${it.producto}${it.color ? ` (${it.color})` : ""}`, 12);
    parrafo(`Pedido N° ${nro(it.numero)} · Importe: ${formatPesos(it.importe)}`, 9, 110);
    const fallas = it.motivo.split(" · ");
    parrafo(fallas.length === 1 ? `Falla: ${it.motivo}` : `Fallas:\n${fallas.map((f) => `• ${f}`).join("\n")}`, 10);
    // Fotos de a dos por fila, sin deformar.
    const celda = (util - 12) / 2;
    for (let f = 0; f < it.fotos.length; f += 2) {
      const fila = it.fotos.slice(f, f + 2).map((foto) => { const e = Math.min(celda / foto.ancho, 220 / foto.alto); return { foto, w: foto.ancho * e, h: foto.alto * e }; });
      const h = Math.max(...fila.map((x) => x.h));
      lugar(h + 10);
      fila.forEach((x, c) => doc.addImage(x.foto.url, "JPEG", m + c * (celda + 12), y, x.w, x.h));
      y += h + 10;
    }
    y += 8; lugar(12); doc.setDrawColor(235); doc.line(m, y - 4, ancho - m, y - 4); y += 12;
  });
  lugar(40);
  doc.setFillColor(28, 25, 23); doc.roundedRect(m, y, util, 32, 6, 6, "F");
  doc.setTextColor(255); doc.setFont("helvetica", "bold"); doc.setFontSize(12);
  doc.text("TOTAL RECLAMADO", m + 12, y + 21); doc.text(formatPesos(i.items.reduce((s, x) => s + x.importe, 0)), ancho - m - 12, y + 21, { align: "right" });
  // Pie en todas las hojas.
  const hojas = doc.getNumberOfPages();
  for (let p = 1; p <= hojas; p++) {
    doc.setPage(p); doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(150);
    doc.text(`${i.empresa.nombre} · Reclamo a ${i.proveedor}`, m, alto - 20); doc.text(`Página ${p} de ${hojas}`, ancho - m, alto - 20, { align: "right" });
  }
  return doc;
}

/** Achica la foto antes de meterla en el PDF: las del celular pesan varios MB. */
export async function prepararFoto(archivo: File): Promise<Foto> {
  const imagen = await createImageBitmap(archivo);
  const e = Math.min(1, 1400 / Math.max(imagen.width, imagen.height));
  const lienzo = document.createElement("canvas");
  lienzo.width = Math.round(imagen.width * e); lienzo.height = Math.round(imagen.height * e);
  const c = lienzo.getContext("2d")!;
  c.fillStyle = "#fff"; c.fillRect(0, 0, lienzo.width, lienzo.height);
  c.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
  imagen.close();
  return { id: crypto.randomUUID(), url: lienzo.toDataURL("image/jpeg", 0.8), ancho: lienzo.width, alto: lienzo.height };
}
