/** Costo histórico (lo último pagado) contra costo de reposición (precio vigente en la lista del proveedor). */
export type Pagado = { proveedorId: string; proveedor: string; codigo: string | null; producto: string; precio: number; fecha: string; pedidoId: string; orden: number };
export type DeLista = { proveedorId: string; codigo: string | null; producto: string; precio: number; vigenteDesde: string };
export type Comparacion = Pagado & { reposicion: number | null };

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

export function compararReposicion(pagados: Pagado[], lista: DeLista[]): Comparacion[] {
  // Una lista vuelta a subir repite productos: gana el precio más nuevo (por alta o por cambio).
  const porCodigo = new Map<string, DeLista>(), porNombre = new Map<string, DeLista>();
  for (const l of [...lista].sort((a, b) => a.vigenteDesde.localeCompare(b.vigenteDesde))) {
    if (l.codigo) porCodigo.set(`${l.proveedorId}|${norm(l.codigo)}`, l);
    porNombre.set(`${l.proveedorId}|${norm(l.producto)}`, l);
  }
  const buscar = (p: Pagado) => (p.codigo ? porCodigo.get(`${p.proveedorId}|${norm(p.codigo)}`) : undefined) ?? porNombre.get(`${p.proveedorId}|${norm(p.producto)}`);

  // La última compra de cada producto.
  const ultimas = new Map<string, Pagado>();
  for (const p of [...pagados].sort((a, b) => a.fecha.localeCompare(b.fecha) || a.orden - b.orden))
    ultimas.set(`${p.proveedorId}|${norm(p.codigo || p.producto)}`, p);

  return [...ultimas.values()]
    .map((p) => ({ ...p, reposicion: buscar(p)?.precio ?? null }))
    // Primero lo que más subió.
    .sort((a, b) => variacion(b) - variacion(a) || a.producto.localeCompare(b.producto));
}

export const variacion = (c: Comparacion) => (c.reposicion == null || !c.precio ? -Infinity : (c.reposicion - c.precio) / c.precio);
