// Campos del formulario de proveedor: los del sistema (fijos) y los que crea la empresa.
export const SECCIONES_FIJAS = ["Datos generales", "Condiciones comerciales"] as const;
export const GRUPO_DEFECTO = "Campos propios";

export type CampoDef = { id?: string; clave: string; etiqueta: string; tipo_dato: string; obligatorio: boolean; grupo: string | null; opciones: string[] };
export type FijoCfg = { clave: string; etiqueta: string | null; oculto: boolean };

export const FIJOS_PROVEEDOR: { clave: string; etiqueta: string; seccion: (typeof SECCIONES_FIJAS)[number]; ocultable: boolean }[] = [
  { clave: "nombre", etiqueta: "Proveedor", seccion: "Datos generales", ocultable: false },
  { clave: "nombre_contacto", etiqueta: "Nombre del contacto", seccion: "Datos generales", ocultable: true },
  { clave: "cuit", etiqueta: "CUIT", seccion: "Datos generales", ocultable: true },
  { clave: "tipo", etiqueta: "Tipo de proveedor", seccion: "Datos generales", ocultable: true },
  { clave: "rubro", etiqueta: "Rubro", seccion: "Datos generales", ocultable: true },
  { clave: "telefono", etiqueta: "Teléfono", seccion: "Datos generales", ocultable: true },
  { clave: "email", etiqueta: "Correo electrónico", seccion: "Datos generales", ocultable: true },
  { clave: "pagina_web", etiqueta: "Página web", seccion: "Datos generales", ocultable: true },
  { clave: "direccion", etiqueta: "Dirección", seccion: "Datos generales", ocultable: true },
  { clave: "ciudad", etiqueta: "Ciudad", seccion: "Datos generales", ocultable: true },
  { clave: "provincia", etiqueta: "Provincia", seccion: "Datos generales", ocultable: true },
  { clave: "codigo_postal", etiqueta: "Código postal", seccion: "Datos generales", ocultable: true },
  { clave: "emite", etiqueta: "Qué comprobante emite", seccion: "Condiciones comerciales", ocultable: false },
  { clave: "condicion_iva", etiqueta: "Condición frente al IVA", seccion: "Condiciones comerciales", ocultable: true },
  { clave: "compra_minima", etiqueta: "Compra mínima ($)", seccion: "Condiciones comerciales", ocultable: true },
  { clave: "plazo_entrega_dias", etiqueta: "Plazo de entrega (días)", seccion: "Condiciones comerciales", ocultable: true },
  { clave: "condicion_pago", etiqueta: "Condición de pago", seccion: "Condiciones comerciales", ocultable: true },
  { clave: "plazo_pago_dias", etiqueta: "Plazo de pago (días)", seccion: "Condiciones comerciales", ocultable: true },
  { clave: "medio_pago", etiqueta: "Medio de pago", seccion: "Condiciones comerciales", ocultable: true },
  { clave: "condiciones_envio", etiqueta: "Condiciones de envío", seccion: "Condiciones comerciales", ocultable: true },
  { clave: "observaciones", etiqueta: "Observaciones", seccion: "Condiciones comerciales", ocultable: true },
];

// En la base, "sin sección" se guarda como 'general' (la columna no admite nulos).
export const GRUPO_BASE = "general";
export const seccionDeGrupo = (g: string | null | undefined) => (!g || g === GRUPO_BASE ? GRUPO_DEFECTO : g);

// Un grupo vacío o igual a una sección del sistema se normaliza para no duplicar secciones.
export function normalizarGrupo(g: string | null | undefined): string {
  const t = (g ?? "").trim().replace(/\s+/g, " ").slice(0, 40);
  if (!t || t.toLowerCase() === GRUPO_DEFECTO.toLowerCase() || t.toLowerCase() === GRUPO_BASE) return GRUPO_BASE;
  return SECCIONES_FIJAS.find((s) => s.toLowerCase() === t.toLowerCase()) ?? t;
}

export function parseOpciones(texto: string): string[] {
  const vistos = new Set<string>();
  return texto.split(/\r?\n/).map((s) => s.trim().slice(0, 60)).filter((s) => s && !vistos.has(s.toLowerCase()) && vistos.add(s.toLowerCase()));
}

export const opcionesDe = (j: unknown): string[] => (Array.isArray(j) ? j.filter((x): x is string => typeof x === "string") : []);

/** Condiciones fiscales que no discriminan IVA: sus ajustes de IVA vienen fijos. */
// «sin_factura» no es una condición fiscal: la llevan las órdenes a proveedores que dan factura X o ninguna (sin crédito fiscal).
export const CONDICIONES_SIN_DISCRIMINAR = ["monotributo", "exento", "consumidor_final", "sin_factura"];
/** Con factura X o sin factura, estos ajustes quedan en «Sin definir» y no se pueden elegir. */
export const BLOQUEADOS_SIN_FACTURA = ["discrimina_iva", "modalidad_habitual_de_precios", "alicuota_habitual_de_iva"];
const SIN_IVA = {
  discrimina_iva: { valor: "No", nota: "No aplica: este proveedor no discrimina IVA por su condición fiscal." },
  modalidad_habitual_de_precios: { valor: "Con IVA incluido", nota: "Fijo: sin discriminar IVA, el precio ya lo incluye." },
};
/** Ajustes que vienen fijos (bloqueados) según la condición frente al IVA del proveedor. */
export const AJUSTES_POR_CONDICION: Record<string, Record<string, { valor: string; nota: string }>> = {
  responsable_inscripto: { discrimina_iva: { valor: "Sí", nota: "Fijo: un Responsable inscripto discrimina IVA." } },
  monotributo: SIN_IVA, exento: SIN_IVA, consumidor_final: SIN_IVA,
};
