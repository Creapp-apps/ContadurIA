// El visor de PDF del navegador necesita su worker y sus decodificadores como archivos sueltos, de la misma versión que la librería.
import { cpSync, mkdirSync } from "node:fs";

mkdirSync("public/pdfjs", { recursive: true });
cpSync("node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs", "public/pdfjs/pdf.worker.min.mjs");
cpSync("node_modules/pdfjs-dist/wasm", "public/pdfjs/wasm", { recursive: true });
