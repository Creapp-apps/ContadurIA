import type { getContext } from "@/lib/auth";
import type { Movimiento } from "@/lib/valuacion";

type Supabase = Awaited<ReturnType<typeof getContext>>["supabase"];
export type ProductoStock = { id: string; nombre: string; movimientos: Movimiento[] };

/** De a páginas: Supabase corta en 1000 filas y los totales quedarían incompletos sin avisar. */
export async function todo<T>(pagina: (desde: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const filas: T[] = [];
  for (let desde = 0; ; desde += 1000) {
    const { data, error } = await pagina(desde);
    if (error || !data) throw new Error("No pudimos leer los datos.");
    filas.push(...data);
    if (data.length < 1000) return filas;
  }
}

/**
 * Entradas y salidas de cada producto, listas para valuar. Una capa por renglón comprado (con sus correcciones ya netas).
 * No cuentan los pedidos eliminados ni las ventas anuladas: ni el movimiento ni su reverso.
 */
export async function cargarCapas(supabase: Supabase): Promise<ProductoStock[]> {
  const movimientos = await todo((d) => supabase.from("movimientos_stock")
    .select("producto_id, fecha, cantidad, costo_unitario, nota, orden_produccion_id, productos(nombre), pedido_items(pedidos_compra(id, numero, fecha, estado)), venta_items(ventas(id, anulada_at))")
    .order("id").range(d, d + 999));
  const productos = new Map<string, { nombre: string; capas: Map<string, Movimiento> }>();
  const iniciales = new Set<string>();
  movimientos.forEach((m, k) => {
    const pedido = m.pedido_items?.pedidos_compra, venta = m.venta_items?.ventas;
    if (pedido?.estado === "anulado" || venta?.anulada_at || (!pedido && /^Pedido #\d+ eliminado$/.test(m.nota ?? ""))) return;
    const p = productos.get(m.producto_id) ?? { nombre: m.productos?.nombre ?? "—", capas: new Map<string, Movimiento>() };
    productos.set(m.producto_id, p);
    const clave = pedido ? `${pedido.id}|${m.costo_unitario}` : `mov-${k}`;
    const previo = p.capas.get(clave);
    if (m.nota === "Stock inicial") iniciales.add(clave);
    p.capas.set(clave, { fecha: pedido?.fecha ?? m.fecha.slice(0, 10), orden: pedido?.numero ?? null, ref: venta?.id ?? (m.orden_produccion_id && Number(m.cantidad) < 0 ? "produccion" : undefined), ...(m.orden_produccion_id ? { produccion: true } : {}), cantidad: (previo?.cantidad ?? 0) + Number(m.cantidad), costo: Number(m.costo_unitario ?? 0) });
  });
  // La existencia inicial es lo más viejo, aunque se haya cargado después: en PEPS sale primero.
  for (const { capas } of productos.values()) {
    const primera = [...capas.values()].reduce((min, c) => (c.fecha < min ? c.fecha : min), "9999");
    for (const [clave, c] of capas) if (iniciales.has(clave)) capas.set(clave, { ...c, fecha: primera, orden: null, inicial: true });
  }
  return [...productos].map(([id, p]) => ({ id, nombre: p.nombre, movimientos: [...p.capas.values()].filter((c) => c.cantidad !== 0) }))
    .filter((p) => p.movimientos.length).sort((a, b) => a.nombre.localeCompare(b.nombre));
}
