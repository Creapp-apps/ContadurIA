import "server-only";
import ExcelJS from "exceljs";

// Columnas del Excel original ("Base de datos") -> campos de la tabla proveedores.
export const COLUMNAS: Record<string, string> = {
  "PROVEEDOR": "nombre", "NOMBRE DEL CONTACTO": "nombre_contacto", "CUIT": "cuit", "DIRECCION": "direccion",
  "CIUDAD": "ciudad", "PROVINCIA": "provincia", "CODIGO POSTAL": "codigo_postal", "CORREO ELECTRONICO": "email",
  "TELEFONO": "telefono", "PAGINA WEB": "pagina_web", "RUBRO": "rubro", "TIPO DE PROVEEDOR": "tipo", "IVA": "condicion_iva",
  "COMPRA MINIMA": "compra_minima", "PLAZO DE ENTREGA (DIAS)": "plazo_entrega_dias", "CONDICION DE PAGO": "condicion_pago",
  "PLAZO DE PAGO (DIAS)": "plazo_pago_dias", "MEDIO DE PAGO": "medio_pago", "CONDICIONES DE ENVIO": "condiciones_envio",
  "OBSERVACIONES": "observaciones", "ESTADO": "estado",
};
export const ENCABEZADOS_PLANTILLA = [
  "PROVEEDOR", "NOMBRE DEL CONTACTO", "CUIT", "DIRECCIÓN", "CIUDAD", "PROVINCIA", "CÓDIGO POSTAL", "CORREO ELECTRÓNICO", "TELÉFONO",
  "PÁGINA WEB", "RUBRO", "TIPO DE PROVEEDOR", "IVA", "COMPRA MÍNIMA", "PLAZO DE ENTREGA (DÍAS)", "CONDICIÓN DE PAGO",
  "PLAZO DE PAGO (DÍAS)", "MEDIO DE PAGO", "CONDICIONES DE ENVÍO", "OBSERVACIONES", "ESTADO",
];

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/\s+/g, " ").trim();

function celda(v: ExcelJS.CellValue): string {
  if (v == null) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((r) => r.text).join("").trim();
    if ("result" in v) return v.result == null ? "" : celda(v.result as ExcelJS.CellValue);
    if ("text" in v) return String(v.text).trim();
    return "";
  }
  return String(v).trim();
}

// CSV mínimo: separador coma o punto y coma (se detecta), comillas dobles, BOM.
function parsearCsv(texto: string): string[][] {
  const t = texto.replace(/^\uFEFF/, "");
  const primera = t.split(/\r?\n/, 1)[0] ?? "";
  const sep = (primera.match(/;/g)?.length ?? 0) > (primera.match(/,/g)?.length ?? 0) ? ";" : ",";
  const filas: string[][] = []; let fila: string[] = [], cur = "", q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true;
    else if (c === sep) { fila.push(cur); cur = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; fila.push(cur); filas.push(fila); fila = []; cur = ""; }
    else cur += c;
  }
  if (cur !== "" || fila.length) { fila.push(cur); filas.push(fila); }
  return filas;
}

export type FilaCruda = { fila: number; datos: Record<string, string> };

export async function leerArchivo(nombre: string, buf: Buffer): Promise<FilaCruda[]> {
  let matriz: { fila: number; celdas: string[] }[];
  if (/\.csv$/i.test(nombre)) {
    matriz = parsearCsv(buf.toString("utf8")).map((c, i) => ({ fila: i + 1, celdas: c.map((x) => x.trim()) }));
  } else {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
    // Prefiere la hoja "Base de datos" del Excel original; si no está, la primera.
    const hoja = wb.worksheets.find((w) => norm(w.name) === "BASE DE DATOS") ?? wb.worksheets[0];
    if (!hoja) throw new Error("El archivo no tiene hojas.");
    matriz = [];
    hoja.eachRow({ includeEmpty: false }, (row, n) => {
      const celdas: string[] = [];
      for (let c = 1; c <= row.cellCount; c++) celdas.push(celda(row.getCell(c).value));
      matriz.push({ fila: n, celdas });
    });
  }
  // Encabezado: la primera fila (de las primeras 25) que contiene "PROVEEDOR" y otra columna conocida.
  const idx = matriz.slice(0, 25).findIndex((f) => {
    const hs = f.celdas.map(norm);
    return hs.includes("PROVEEDOR") && hs.filter((h) => h in COLUMNAS).length >= 2;
  });
  if (idx < 0) throw new Error("No encontré la fila de encabezados. Usá la plantilla o la hoja \"Base de datos\" del Excel original.");
  const mapa = matriz[idx].celdas.map((h) => COLUMNAS[norm(h)] ?? null);
  const salida: FilaCruda[] = [];
  for (const f of matriz.slice(idx + 1)) {
    const datos: Record<string, string> = {};
    mapa.forEach((campo, i) => { if (campo && f.celdas[i]) datos[campo] = f.celdas[i]; });
    if (Object.keys(datos).length && datos.nombre) salida.push({ fila: f.fila, datos });
  }
  return salida;
}

// Valores sueltos del Excel -> valores del sistema.
export function normalizarValores(d: Record<string, string>) {
  const o = { ...d };
  const iva = norm(o.condicion_iva ?? "");
  o.condicion_iva = !iva ? "" : iva.includes("INSCRIPTO") ? "responsable_inscripto" : iva.includes("MONOTRIB") ? "monotributo" : iva.includes("EXENTO") ? "exento" : iva.includes("CONSUMIDOR") ? "consumidor_final" : iva.toLowerCase().replace(/ /g, "_");
  const tipo = norm(o.tipo ?? "");
  o.tipo = !tipo ? "" : tipo.startsWith("JURID") ? "juridica" : tipo.startsWith("FISIC") ? "fisica" : tipo.toLowerCase();
  const est = norm(o.estado ?? "");
  o.estado = est === "INACTIVO" || est === "INACTIVA" ? "inactivo" : "activo";
  return o;
}
