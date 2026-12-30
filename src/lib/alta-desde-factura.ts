/** Alta de un proveedor a partir de lo leído en una factura. Solo completa lo que pasa las mismas validaciones del formulario. */
import { cuitValido, emailValido, telefonoValido, urlValida } from "./validaciones";

export type EmisorLeido = Partial<Record<"nombre" | "cuit" | "condicion_iva" | "direccion" | "telefono" | "email" | "pagina_web" | "ciudad" | "provincia" | "codigo_postal" | "condicion_venta", string | null>>;
export type Invalido = { campo: string; valor: string };

const digitos = (s: string) => s.replace(/\D/g, "");
// Los 10 dígitos nacionales: sin +54, sin el 9 de celulares y sin el 0 de larga distancia.
const nacional = (s: string) => digitos(s).replace(/^54(?=\d{10})/, "").replace(/^9(?=\d{10}$)/, "").replace(/^0/, "");

export function datosDeFactura({ emisor, tipo }: { emisor: EmisorLeido; tipo: string }) {
  const valores: Record<string, string> = {}, invalidos: Invalido[] = [];
  const t = (k: keyof EmisorLeido) => emisor[k]?.trim() ?? "";
  const poner = (campo: string, valor: string) => { if (valor) valores[campo] = valor; };
  const validar = (campo: string, crudo: string, valido: boolean, valor = crudo) => { if (!crudo) return; if (valido) valores[campo] = valor; else invalidos.push({ campo, valor: crudo }); };

  poner("nombre", t("nombre"));
  const cuit = digitos(t("cuit"));
  validar("cuit", t("cuit"), cuit.length === 11 && cuitValido(cuit), `${cuit.slice(0, 2)}-${cuit.slice(2, 10)}-${cuit.slice(10)}`);
  // Una factura A solo la emite un responsable inscripto; una C puede ser monotributo o exento.
  poner("condicion_iva", t("condicion_iva") || (tipo === "factura_a" ? "responsable_inscripto" : ""));
  poner("emite", ["factura_a", "factura_c", "factura_x"].includes(tipo) ? tipo : "");
  poner("direccion", t("direccion"));
  const tel = nacional(t("telefono")), area = tel.startsWith("11") ? 2 : 3;
  validar("telefono", t("telefono"), tel.length === 10 && telefonoValido(tel), `${tel.slice(0, area)} ${tel.slice(area)}`);
  validar("email", t("email"), emailValido(t("email")));
  validar("pagina_web", t("pagina_web"), urlValida(t("pagina_web")));
  poner("ciudad", t("ciudad"));
  poner("provincia", t("provincia"));
  const cp = t("codigo_postal").match(/\d{4}/)?.[0] ?? "";
  validar("codigo_postal", t("codigo_postal"), !!cp, cp);
  poner("condicion_pago", t("condicion_venta"));
  return { valores, invalidos };
}

export type Existente = { id: string; nombre: string; cuit: string | null; telefono: string | null; email: string | null; pagina_web: string | null; direccion: string | null };
export type Cruce = { campo: keyof Existente; valor: string; proveedorId: string; proveedor: string };

const texto = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const COMPARAR: Record<string, (s: string) => string> = {
  cuit: digitos, nombre: texto, telefono: nacional, email: texto,
  pagina_web: (s) => texto(s).replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/$/, ""), direccion: texto,
};

/** Datos cargados que ya figuran en otro proveedor, empezando por los que más identifican. */
export function cruces(valores: Record<string, string>, existentes: Existente[]): Cruce[] {
  return (["cuit", "nombre", "telefono", "email", "pagina_web", "direccion"] as const).flatMap((campo) => {
    const norma = COMPARAR[campo], mio = norma(valores[campo] ?? "");
    if (!mio) return [];
    return existentes.filter((p) => norma(p[campo] ?? "") === mio).map((p) => ({ campo, valor: valores[campo], proveedorId: p.id, proveedor: p.nombre }));
  });
}
