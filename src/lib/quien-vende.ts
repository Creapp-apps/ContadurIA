/** Avisa si un producto escrito a mano no es de los que vende el proveedor elegido, pero sí otro. No bloquea. */
export type Vende = { proveedorId: string; producto: string; pedido: string | null; fecha: string | null }; // fecha null = viene de su lista de precios

const VACIAS = new Set(["de", "del", "la", "el", "los", "las", "con", "para", "por", "en", "y", "x"]);
// Se recortan plurales de la misma forma en ambos lados: «mates» y «mate» quedan iguales.
const palabras = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[^a-z0-9]+/)
  .filter((p) => p && !VACIAS.has(p)).map((p) => (p.length > 3 ? p.replace(/s$/, "").replace(/e$/, "") : p));

/** Coinciden si todas las palabras de uno están en el otro («termo» y «Termo acero 1 L»). */
function parecido(a: string[], b: string[]) {
  const [corto, largo] = a.length <= b.length ? [a, b] : [b, a];
  return corto.length > 0 && corto.some((p) => p.length > 2) && corto.every((p) => largo.includes(p));
}

/** Otros proveedores que venden eso, primero los de pedido más reciente. Vacío si lo vende el elegido o nadie. */
export function otrosQueVenden(descripcion: string, elegido: string, datos: Vende[], ignorarPedido?: string) {
  const buscado = palabras(descripcion);
  const otros = new Map<string, string | null>();
  for (const d of datos) {
    if ((ignorarPedido && d.pedido === ignorarPedido) || !parecido(buscado, palabras(d.producto))) continue;
    if (d.proveedorId === elegido) return [];
    const antes = otros.get(d.proveedorId);
    if (antes === undefined || (d.fecha ?? "") > (antes ?? "")) otros.set(d.proveedorId, d.fecha);
  }
  return [...otros].sort((a, b) => (b[1] ?? "").localeCompare(a[1] ?? "")).map(([proveedorId, fecha]) => ({ proveedorId, fecha }));
}
