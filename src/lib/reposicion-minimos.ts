/** Lo que ya está pedido y todavía no entró al stock, y cuánto falta para el mínimo de compra del proveedor. */
export type Viene = { pedidas: number; enCamino: number; porControlar: number };
type Item = {
  producto_id: string | null; descripcion: string; color: string | null; cantidad: number; cantidad_recibida: number | null;
  conStock: boolean; controlado: boolean; repuestasPorControlar: number;
};
type Producto = { id: string; nombre: string; color: string | null };

// La misma regla que usa la base al sumar al stock: el producto elegido o, si no, mismo nombre y color.
const clave = (nombre: string, color: string | null) => `${nombre.trim().toLowerCase()}|${(color ?? "").trim().toLowerCase()}`;
const r3 = (n: number) => Math.round(n * 1000) / 1000;

export function porLlegar(productos: Producto[], pedidos: { estado: string; items: Item[] }[]) {
  const porNombre = new Map(productos.map((p) => [clave(p.nombre, p.color), p.id]));
  const porProducto = new Map<string, Viene>();
  const nuevos = new Map<string, Viene & { nombre: string; color: string | null }>();
  const columna: Record<string, keyof Viene> = { borrador: "pedidas", confirmado: "pedidas", en_camino: "enCamino", recibido: "porControlar" };
  for (const p of pedidos) {
    const c = columna[p.estado];
    if (!c) continue;
    for (const i of p.items) {
      const cantidad = c !== "porControlar" ? i.cantidad
        : i.repuestasPorControlar + (i.conStock || i.controlado ? 0 : i.cantidad_recibida ?? i.cantidad);
      if (!(cantidad > 0)) continue;
      const id = i.producto_id ?? porNombre.get(clave(i.descripcion, i.color));
      const k = id ?? clave(i.descripcion, i.color);
      const v = (id ? porProducto.get(id) : nuevos.get(k)) ?? { pedidas: 0, enCamino: 0, porControlar: 0 };
      const sumado = { ...v, [c]: r3(v[c] + cantidad) };
      if (id) porProducto.set(id, sumado);
      else nuevos.set(k, { nombre: i.descripcion.trim(), color: i.color, ...sumado });
    }
  }
  return { porProducto, nuevos: [...nuevos.values()] };
}

/** Cuánto falta para el mínimo que exige el proveedor (0 si llega, no hay mínimo o no hay nada cargado). */
export const faltaMinimo = (minimo: number | null | undefined, mercaderia: number) =>
  minimo && mercaderia > 0 ? Math.max(0, Math.round((minimo - mercaderia) * 100) / 100) : 0;

/** Lo que está bajo el mínimo. `falta` es lo que todavía hay que pedir, descontando lo que ya viene. */
export function aReponer<T extends { stock: number; stock_minimo: number; viene: Viene | null }>(productos: T[]) {
  return productos.filter((p) => p.stock < p.stock_minimo).map((p) => {
    const enViaje = p.viene ? r3(p.viene.pedidas + p.viene.enCamino + p.viene.porControlar) : 0;
    return { ...p, enViaje, falta: Math.max(0, r3(p.stock_minimo - p.stock - enViaje)) };
  }).sort((a, b) => b.falta - a.falta);
}
