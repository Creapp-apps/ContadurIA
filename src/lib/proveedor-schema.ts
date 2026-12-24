import { z } from "zod";

export function cuitValido(c: string) {
  const d = c.replace(/\D/g, "");
  if (d.length !== 11 || /^0+$/.test(d)) return false;
  const pesos = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
  const suma = pesos.reduce((s, p, i) => s + p * Number(d[i]), 0);
  let v = 11 - (suma % 11);
  if (v === 11) v = 0;
  if (v === 10) return false;
  return v === Number(d[10]);
}
export const formatoCuit = (c: string) => { const d = c.replace(/\D/g, ""); return `${d.slice(0, 2)}-${d.slice(2, 10)}-${d.slice(10)}`; };

const txt = z.string().trim().transform((v) => (v === "" ? null : v));
const entero = z.string().trim().transform((v, ctx) => {
  if (v === "") return null;
  if (!/^\d+$/.test(v)) { ctx.issues.push({ code: "custom", message: "Ingresá un número entero mayor o igual a cero.", input: v }); return z.NEVER; }
  return Number(v);
});
const importe = z.string().trim().transform((v, ctx) => {
  if (v === "") return null;
  const n = Number(v.replace(/\./g, "").replace(",", "."));
  if (!Number.isFinite(n) || n < 0) { ctx.issues.push({ code: "custom", message: "Ingresá un importe válido.", input: v }); return z.NEVER; }
  return n;
});

export const TIPOS = [["juridica", "Jurídica"], ["fisica", "Física"]] as const;
export const CONDICIONES_IVA = [
  ["responsable_inscripto", "Responsable inscripto"], ["monotributo", "Monotributo"],
  ["exento", "Exento"], ["consumidor_final", "Consumidor final"],
] as const;

export const proveedorSchema = z.object({
  nombre: z.string().trim().min(1, "El nombre del proveedor es obligatorio."),
  nombre_contacto: txt,
  cuit: txt.refine((v) => v === null || cuitValido(v), "El CUIT no es válido.").transform((v) => (v ? formatoCuit(v) : null)),
  direccion: txt, ciudad: txt, provincia: txt, codigo_postal: txt,
  email: txt.refine((v) => v === null || z.email().safeParse(v).success, "Ingresá un email válido."),
  telefono: txt, pagina_web: txt, rubro: txt,
  tipo: z.enum(["juridica", "fisica", ""]).transform((v) => (v === "" ? null : v)),
  condicion_iva: z.enum(["responsable_inscripto", "monotributo", "exento", "consumidor_final", ""]).transform((v) => (v === "" ? null : v)),
  compra_minima: importe,
  plazo_entrega_dias: entero,
  condicion_pago: txt,
  plazo_pago_dias: entero,
  medio_pago: txt, condiciones_envio: txt, observaciones: txt,
});
export type ProveedorInput = z.output<typeof proveedorSchema>;
