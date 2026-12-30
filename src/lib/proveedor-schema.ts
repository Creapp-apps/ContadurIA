import { z } from "zod";
import { cpValido, cuitValido, emailValido, telefonoValido, urlValida } from "./validaciones";

export { cuitValido } from "./validaciones";
export const formatoCuit = (c: string) => { const d = c.replace(/\D/g, ""); return `${d.slice(0, 2)}-${d.slice(2, 10)}-${d.slice(10)}`; };

const txt = z.string().trim().transform((v) => (v === "" ? null : v));
const entero = z.string().trim().transform((v, ctx) => {
  if (v === "") return null;
  if (!/^\d+$/.test(v)) { ctx.issues.push({ code: "custom", message: "Ingresá un número entero mayor o igual a cero.", input: v }); return z.NEVER; }
  return Number(v);
});
const importe = z.string().trim().transform((v, ctx) => {
  if (v === "") return null;
  const n = Number(v.replace(/[$\s]/g, "").replace(/\./g, "").replace(",", "."));
  if (!Number.isFinite(n) || n < 0) { ctx.issues.push({ code: "custom", message: "Ingresá un importe válido.", input: v }); return z.NEVER; }
  return n;
});

export const TIPOS = [["juridica", "Jurídica"], ["fisica", "Física"]] as const;
export const CONDICIONES_IVA = [
  ["responsable_inscripto", "Responsable inscripto"], ["monotributo", "Monotributo"],
  ["exento", "Exento"], ["consumidor_final", "Consumidor final"],
] as const;

const campos = z.object({
  nombre: z.string().trim().min(1, "El nombre del proveedor es obligatorio."),
  nombre_contacto: txt,
  cuit: txt.refine((v) => v === null || cuitValido(v), "El CUIT no es válido.").transform((v) => (v ? formatoCuit(v) : null)),
  direccion: txt, ciudad: txt, provincia: txt,
  codigo_postal: txt.refine((v) => v === null || cpValido(v), "El código postal tiene 4 dígitos."),
  email: txt.refine((v) => v === null || (z.email().safeParse(v).success && emailValido(v)), "Revisá el email: parece mal escrito (¿termina en .com?)."),
  telefono: txt.refine((v) => v === null || telefonoValido(v), "Un teléfono tiene entre 8 y 13 dígitos, con código de área."),
  pagina_web: txt.refine((v) => v === null || urlValida(v), "Ingresá una dirección válida, por ejemplo www.proveedor.com."),
  rubro: txt,
  tipo: z.enum(["juridica", "fisica", ""]).transform((v) => (v === "" ? null : v)),
  condicion_iva: z.enum(["responsable_inscripto", "monotributo", "exento", "consumidor_final", ""]).transform((v) => (v === "" ? null : v)),
  emite: z.enum(["factura_a", "factura_c", "factura_x", "ninguno", ""]).transform((v) => (v === "" ? null : v)),
  compra_minima: importe,
  plazo_entrega_dias: entero,
  condicion_pago: txt,
  plazo_pago_dias: entero,
  medio_pago: txt, condiciones_envio: txt, observaciones: txt,
  cotiza_usd: z.string().optional().transform((v) => v === "on"),
  dolar_tipo: z.enum(["blue", "oficial", "mep", "acordado", ""]).optional().transform((v) => v || "blue"),
  dolar_acordado: importe.optional().transform((v) => v ?? null),
});
export const CAMPOS_PROVEEDOR = Object.keys(campos.shape);
export const proveedorSchema = campos.superRefine((d, ctx) => {
  if (d.cotiza_usd && d.dolar_tipo === "acordado" && !d.dolar_acordado) ctx.addIssue({ code: "custom", path: ["dolar_acordado"], message: "Ingresá el valor del dólar acordado." });
}).transform((d) => {
  // Sin dólares no hay regla; el valor fijo solo vale con «acordado».
  const dolar_tipo = d.cotiza_usd ? d.dolar_tipo : "blue" as const;
  return { ...d, dolar_tipo, dolar_acordado: dolar_tipo === "acordado" ? d.dolar_acordado : null };
});
export type ProveedorInput = z.output<typeof proveedorSchema>;
