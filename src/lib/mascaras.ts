import { cpValido, emailValido, cuitValido, telefonoValido, urlValida } from "./validaciones";

export type Mascara = "email" | "cuit" | "telefono" | "cp" | "entero" | "importe" | "pesos" | "cantidad" | "cantidad4" | "porcentaje" | "ajuste" | "url";

type Def = {
  /** Deja solo los caracteres permitidos y aplica el formato fijo. */
  limpiar: (v: string) => string;
  /** ¿Este carácter cuenta para ubicar el cursor? (los separadores no cuentan) */
  sig: (c: string) => boolean;
  inputMode: "numeric" | "decimal" | "tel" | "url" | "text";
  placeholder?: string;
  /** Mensaje si el valor, ya completo, no es válido. */
  validar?: (v: string) => string | null;
  /** Valida enseguida, sin esperar a que salga del campo. */
  completo?: (v: string) => boolean;
};

const digitos = (v: string, max: number) => v.replace(/\D/g, "").slice(0, max);

// Decimal con coma. Acepta punto o coma al tipear; si pegan "1.234,56" interpreta los puntos como miles.
function decimal(v: string, dec: number, firmado = false) {
  const neg = firmado && /^\s*[-−–]/.test(v);
  let s = v.replace(/[^\d.,]/g, "");
  if (s.includes(",")) s = s.replace(/\./g, "");
  else if ((s.match(/\./g) ?? []).length > 1) s = s.replace(/\./g, "");
  else s = s.replace(".", ",");
  const i = s.indexOf(",");
  if (i >= 0) s = s.slice(0, i) + "," + s.slice(i + 1).replace(/,/g, "").slice(0, dec);
  if (s.startsWith(",")) s = "0" + s;
  s = s.replace(/^0+(?=\d)/, "");
  return (neg ? "-" : "") + s.slice(0, 14);
}

const esNumerico = (c: string) => /[\d,-]/.test(c);

export const MASCARAS: Record<Mascara, Def> = {
  email: {
    limpiar: (v) => v.replace(/\s/g, "").toLowerCase().slice(0, 120), sig: () => true, inputMode: "text", placeholder: "nombre@empresa.com",
    validar: (v) => (!v.trim() || emailValido(v) ? null : "Revisá el email: parece mal escrito (¿termina en .com?). Ejemplo: nombre@empresa.com."),
  },
  cuit: {
    limpiar: (v) => { const d = digitos(v, 11); return d.length <= 2 ? d : d.length <= 10 ? `${d.slice(0, 2)}-${d.slice(2)}` : `${d.slice(0, 2)}-${d.slice(2, 10)}-${d.slice(10)}`; },
    sig: (c) => /\d/.test(c), inputMode: "numeric", placeholder: "30-12345678-9",
    completo: (v) => digitos(v, 11).length === 11,
    validar: (v) => { const d = digitos(v, 11); if (!d) return null; if (d.length < 11) return "El CUIT tiene 11 dígitos."; return cuitValido(d) ? null : "El CUIT no es válido: revisá los números."; },
  },
  telefono: {
    limpiar: (v) => v.replace(/[^\d+()\-\s]/g, "").replace(/(?!^)\+/g, "").replace(/\s{2,}/g, " ").replace(/^\s+/, "").slice(0, 22),
    sig: (c) => /[\d+]/.test(c), inputMode: "tel", placeholder: "11 2345-6789",
    validar: (v) => (!v.trim() || telefonoValido(v) ? null : "Un teléfono tiene entre 8 y 13 dígitos, con código de área."),
  },
  cp: {
    limpiar: (v) => digitos(v, 4), sig: (c) => /\d/.test(c), inputMode: "numeric", placeholder: "1425",
    completo: (v) => v.length === 4,
    validar: (v) => (!v || cpValido(v) ? null : "El código postal tiene 4 dígitos."),
  },
  entero: { limpiar: (v) => digitos(v, 4), sig: (c) => /\d/.test(c), inputMode: "numeric" },
  importe: { limpiar: (v) => decimal(v, 2), sig: esNumerico, inputMode: "decimal" },
  // Pesos: "$150.000,50". Los puntos son siempre miles y la coma es el decimal.
  pesos: {
    limpiar: (v) => {
      const s = v.replace(/[^\d,]/g, "");
      const i = s.indexOf(",");
      let ent = i >= 0 ? s.slice(0, i) : s;
      const dec = i >= 0 ? s.slice(i + 1).replace(/,/g, "").slice(0, 2) : null;
      ent = ent.replace(/^0+(?=\d)/, "").slice(0, 12);
      if (!ent && dec === null) return "";
      ent = (ent || "0").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
      return "$" + ent + (dec === null ? "" : "," + dec);
    },
    sig: (c) => /[\d,]/.test(c), inputMode: "decimal", placeholder: "$0",
  },
  cantidad: { limpiar: (v) => decimal(v, 3), sig: esNumerico, inputMode: "decimal" },
  cantidad4: { limpiar: (v) => decimal(v, 4), sig: esNumerico, inputMode: "decimal" },
  porcentaje: { limpiar: (v) => { const s = decimal(v, 2); return Number(s.replace(",", ".")) > 100 ? "100" : s; }, sig: esNumerico, inputMode: "decimal" },
  ajuste: { limpiar: (v) => decimal(v, 3, true), sig: esNumerico, inputMode: "decimal" },
  url: {
    limpiar: (v) => v.replace(/\s/g, "").slice(0, 150), sig: () => true, inputMode: "url", placeholder: "www.proveedor.com",
    validar: (v) => (!v.trim() || urlValida(v) ? null : "Ingresá una dirección válida, por ejemplo www.proveedor.com."),
  },
};

/** Aplica la máscara al input y deja el cursor donde el usuario lo esperaría. */
export function aplicarMascara(el: HTMLInputElement, def: Def) {
  const antes = el.value, pos = el.selectionStart ?? antes.length;
  const nuevo = def.limpiar(antes);
  if (nuevo === antes) return;
  const n = [...antes.slice(0, pos)].filter(def.sig).length;
  el.value = nuevo;
  let c = 0, i = 0;
  while (i < nuevo.length && c < n) { if (def.sig(nuevo[i])) c++; i++; }
  if (document.activeElement === el) el.setSelectionRange(i, i);
}
