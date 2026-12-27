import type { Precio } from "@/app/(app)/proveedores/archivos-actions";
import { codigoIva, estadoIva, OPCIONES_IVA, type ReglaIva } from "@/lib/iva";
import { parsePesos } from "@/lib/pesos";

/** Planilla propia: se descarga, se edita y se vuelve a subir. Se lee directo, sin IA. */
const COLUMNAS = ["ID (no modificar)", "Código", "Producto", "Unidad", "Colores", "Precio", "IVA"] as const;
export type FilaPlanilla = { id: string; codigo: string; producto: string; unidad: string; colores: string; precio: number; iva: string };

export async function descargarPlanilla(lista: Precio[], regla: ReglaIva) {
  const { Workbook } = await import("exceljs");
  const wb = new Workbook();
  const ws = wb.addWorksheet("Lista de precios");
  ws.columns = COLUMNAS.map((c, i) => ({ header: c, width: [38, 14, 44, 14, 22, 14, 16][i] }));
  lista.forEach((p) => {
    const e = estadoIva(p, regla);
    ws.addRow([p.id, p.codigo ?? "", p.producto, p.unidad ?? "", p.colores.join(", "), Number(p.precio), OPCIONES_IVA.find(([k]) => k === codigoIva(e.incluido, e.alicuota))?.[1].replace(",", ".") ?? ""]);
  });
  // Filas libres para productos nuevos, con el mismo desplegable de IVA.
  for (let f = 2; f <= lista.length + 51; f++) {
    ws.getCell(f, 7).dataValidation = { type: "list", allowBlank: true, formulae: [`"${OPCIONES_IVA.map(([, l]) => l.replace(",", ".")).join(",")}"`] };
  }
  ws.getColumn(2).numFmt = "@";
  ws.getColumn(6).numFmt = '"$"#,##0.00';
  ws.getColumn(1).font = { color: { argb: "FF999999" } };
  ws.getRow(1).font = { bold: true };
  ws.views = [{ state: "frozen", ySplit: 1 }];
  const url = URL.createObjectURL(new Blob([await wb.xlsx.writeBuffer()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const a = document.createElement("a");
  a.href = url; a.download = `lista-de-precios-${new Date().toLocaleDateString("en-CA")}.xlsx`; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** `null` = no es la planilla propia: que la lea la IA. */
export async function leerPlanilla(buf: ArrayBuffer): Promise<{ filas: FilaPlanilla[]; ignoradas: number } | null> {
  const { Workbook } = await import("exceljs");
  const wb = new Workbook();
  await wb.xlsx.load(buf);
  const ws = wb.worksheets[0];
  if (!ws || COLUMNAS.some((c, i) => String(ws.getCell(1, i + 1).value ?? "").trim() !== c)) return null;
  const filas: FilaPlanilla[] = [];
  let ignoradas = 0;
  ws.eachRow((row, n) => {
    if (n === 1) return;
    const txt = (i: number) => row.getCell(i).text.trim();
    const v = row.getCell(6).value;
    const crudo = v && typeof v === "object" && "result" in v ? v.result : v;
    const precio = typeof crudo === "number" ? crudo : txt(6) ? parsePesos(txt(6)) : NaN;
    const producto = txt(3);
    if (!producto && !txt(6)) return; // fila vacía
    if (!producto || !Number.isFinite(precio) || precio < 0) { ignoradas++; return; }
    const etiqueta = txt(7).replace(".", ",");
    filas.push({ id: txt(1), codigo: txt(2), producto, unidad: txt(4), colores: txt(5), precio: Math.round(precio * 100) / 100, iva: OPCIONES_IVA.find(([, l]) => l === etiqueta)?.[0] ?? "" });
  });
  return { filas, ignoradas };
}
