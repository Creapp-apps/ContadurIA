// Achica PDF e imágenes en el navegador, antes de subirlos: ahorra almacenamiento y entra en el límite de la lectura con IA.

const MB = 1024 * 1024;
/** Por debajo de esto no se toca: una factura electrónica conserva su texto y su firma. */
const PDF_DESDE = 2 * MB;
/** Lo que tiene que pesar un PDF para que la IA lo pueda leer (el envío admite 4 MB). */
const PDF_META = 3.8 * MB;
const IMAGEN_DESDE = 1 * MB;
export const MAX_ORIGINAL = 100 * MB;

const aJpeg = (lienzo: HTMLCanvasElement, calidad: number) =>
  new Promise<Blob>((ok, mal) => lienzo.toBlob((b) => (b ? ok(b) : mal(new Error("No pudimos convertir la imagen."))), "image/jpeg", calidad));

function lienzoBlanco(ancho: number, alto: number) {
  const lienzo = document.createElement("canvas");
  lienzo.width = Math.round(ancho); lienzo.height = Math.round(alto);
  const c = lienzo.getContext("2d")!;
  c.fillStyle = "#fff"; c.fillRect(0, 0, lienzo.width, lienzo.height);
  return { lienzo, c };
}

/** Rearma el PDF con cada página como foto de 1000 px de ancho. La calidad baja solo si hace falta para llegar a la meta. */
async function comprimirPdf(file: File, avance: (hechas: number, total: number) => void): Promise<Blob> {
  const [pdfjs, { jsPDF }] = await Promise.all([import("pdfjs-dist/legacy/build/pdf.mjs"), import("jspdf")]);
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
  const tarea = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), wasmUrl: "/pdfjs/wasm/" });
  try {
    const pdf = await tarea.promise;
    let salida: InstanceType<typeof jsPDF> | null = null, usado = 0;
    for (let n = 1; n <= pdf.numPages; n++) {
      avance(n, pdf.numPages);
      const pagina = await pdf.getPage(n);
      const base = pagina.getViewport({ scale: 1 });
      const viewport = pagina.getViewport({ scale: 1000 / Math.min(base.width, base.height) });
      const { lienzo } = lienzoBlanco(viewport.width, viewport.height);
      await pagina.render({ canvas: lienzo, viewport }).promise;
      const cupo = (PDF_META - usado) / (pdf.numPages - n + 1);
      let calidad = 0.65, foto = await aJpeg(lienzo, calidad);
      while (foto.size > cupo && calidad > 0.45) foto = await aJpeg(lienzo, (calidad -= 0.1));
      usado += foto.size;
      const medida: [number, number] = [base.width, base.height];
      const orientacion = base.width > base.height ? "l" : "p";
      if (salida) salida.addPage(medida, orientacion);
      else salida = new jsPDF({ unit: "pt", format: medida, orientation: orientacion });
      salida.addImage(new Uint8Array(await foto.arrayBuffer()), "JPEG", 0, 0, base.width, base.height);
      lienzo.width = lienzo.height = 0; // libera memoria: son muchas páginas grandes
      pagina.cleanup();
    }
    return salida!.output("blob");
  } finally {
    await tarea.destroy();
  }
}

async function comprimirImagen(file: File): Promise<Blob> {
  const img = await createImageBitmap(file, { imageOrientation: "from-image" });
  const k = Math.min(1, 2000 / Math.max(img.width, img.height));
  const { lienzo, c } = lienzoBlanco(img.width * k, img.height * k);
  c.drawImage(img, 0, 0, lienzo.width, lienzo.height);
  img.close();
  return aJpeg(lienzo, 0.78);
}

/** Devuelve la versión más liviana. Si no hace falta, no se puede o no gana nada, devuelve el original. */
export async function comprimir(file: File, avance: (hechas: number, total: number) => void = () => {}): Promise<File> {
  const esPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
  const esFoto = /^image\/(jpeg|png|webp)$/.test(file.type);
  if (file.size > MAX_ORIGINAL || !(esPdf ? file.size > PDF_DESDE : esFoto && file.size > IMAGEN_DESDE)) return file;
  try {
    const liviano = esPdf ? await comprimirPdf(file, avance) : await comprimirImagen(file);
    if (liviano.size >= file.size) return file;
    return esPdf ? new File([liviano], file.name, { type: "application/pdf" })
      : new File([liviano], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch (e) {
    console.error("No se pudo comprimir", file.name, e); // ej. PDF con contraseña: se sigue con el original
    return file;
  }
}
