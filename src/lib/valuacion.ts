// Valuación de mercadería: con qué costo sale lo que se vende y cuánto vale lo que queda.
// Perpetuo: las entradas y salidas se procesan en orden de fecha.
export const METODOS = [["ultimo", "Último precio"], ["peps", "PEPS"], ["ueps", "UEPS"], ["ppp", "Promedio ponderado"]] as const;
export type Metodo = (typeof METODOS)[number][0];
export type Movimiento = { fecha: string; orden: number | null; cantidad: number; costo: number; ref?: string; inicial?: boolean; produccion?: boolean }; // cantidad < 0 = salida
export type Capa = { fecha: string; orden: number | null; cantidad: number; costo: number; ref?: string };

const r2 = (n: number) => Math.round(n * 100) / 100, r3 = (n: number) => Math.round(n * 1000) / 1000;

export function valuar(movimientos: Movimiento[], metodo: Metodo, venta = 0) {
  let capas: Capa[] = [], vendidas = 0, costoSalidas = 0;
  const usadas: Capa[] = []; // de qué compra salió cada unidad
  const salir = (cantidad: number, ref?: string): number => {
    let falta = cantidad;
    while (falta > 0 && capas.length) {
      const i = metodo === "ueps" ? capas.length - 1 : 0, c = capas[i], toma = Math.min(falta, c.cantidad);
      c.cantidad = r3(c.cantidad - toma); falta = r3(falta - toma);
      usadas.push({ ...c, cantidad: toma, ref });
      vendidas = r3(vendidas + toma); costoSalidas += toma * c.costo;
      if (c.cantidad <= 0) capas.splice(i, 1);
    }
    return falta;
  };
  let deudas: { cantidad: number; ref?: string }[] = []; // ventas fechadas antes de la compra que las cubre
  // Mismo día: primero entra y después sale.
  for (const m of [...movimientos].sort((a, b) => a.fecha.localeCompare(b.fecha) || Math.sign(b.cantidad) - Math.sign(a.cantidad) || (a.orden ?? 0) - (b.orden ?? 0))) {
    if (m.cantidad < 0) { const falta = salir(-m.cantidad, m.ref); if (falta > 0) deudas.push({ cantidad: falta, ref: m.ref }); continue; }
    capas.push({ fecha: m.fecha, orden: m.orden, cantidad: m.cantidad, costo: m.costo });
    // Todo lo que hay vale lo último que se pagó. Una entrada sin costo (p. ej. liquidación) no cambia el precio.
    if (metodo === "ultimo") {
      const precio = m.costo > 0 ? m.costo : (capas.at(-2)?.costo ?? 0);
      capas = [{ fecha: m.fecha, orden: m.orden, cantidad: r3(capas.reduce((s, c) => s + c.cantidad, 0)), costo: precio }];
    }
    if (metodo === "ppp") {
      const q = capas.reduce((s, c) => s + c.cantidad, 0), v = capas.reduce((s, c) => s + c.cantidad * c.costo, 0);
      capas = [{ fecha: m.fecha, orden: null, cantidad: r3(q), costo: v / q }];
    }
    deudas = deudas.map((d) => ({ ...d, cantidad: salir(d.cantidad, d.ref) })).filter((d) => d.cantidad > 0);
  }
  const antes = usadas.length;
  salir(venta);
  const cantidad = r3(capas.reduce((s, c) => s + c.cantidad, 0)), valor = r2(capas.reduce((s, c) => s + c.cantidad * c.costo, 0));
  return { capas, usadas, simuladas: usadas.slice(antes), cantidad, valor, vendidas, costoSalidas: r2(costoSalidas), unitario: cantidad > 0 ? r2(valor / cantidad) : 0 };
}

/** CMV = existencia inicial + compras + producción neta − existencia final, para [desde, hasta]. La existencia inicial cargada a mano no es una compra,
 *  y producir no es comprar ni vender: lo que entra hecho se compensa con los insumos que salen. */
export function periodo(movimientos: Movimiento[], metodo: Metodo, desde: string, hasta: string) {
  const ei = valuar(movimientos.filter((m) => m.fecha < desde || (m.inicial && m.fecha <= hasta)), metodo);
  const ef = valuar(movimientos.filter((m) => m.fecha <= hasta), metodo);
  const entradas = movimientos.filter((m) => m.cantidad > 0 && !m.inicial && !m.produccion && m.fecha >= desde && m.fecha <= hasta);
  const compras = { cantidad: r3(entradas.reduce((s, m) => s + m.cantidad, 0)), valor: r2(entradas.reduce((s, m) => s + m.cantidad * m.costo, 0)) };
  // Lo consumido al producir se valúa con el mismo método que la existencia.
  const consumido = (v: typeof ei) => v.usadas.filter((u) => u.ref === "produccion");
  const hechas = movimientos.filter((m) => m.produccion && m.cantidad > 0 && m.fecha >= desde && m.fecha <= hasta);
  const total = (l: { cantidad: number; costo: number }[]) => ({ cantidad: l.reduce((s, m) => s + m.cantidad, 0), valor: l.reduce((s, m) => s + m.cantidad * m.costo, 0) });
  const entra = total(hechas), antes = total(consumido(ei)), ahora = total(consumido(ef));
  const produccion = { cantidad: r3(entra.cantidad - (ahora.cantidad - antes.cantidad)), valor: r2(entra.valor - (ahora.valor - antes.valor)) };
  return {
    produccion,
    ei: { cantidad: ei.cantidad, valor: ei.valor }, compras, ef: { cantidad: ef.cantidad, valor: ef.valor },
    cmv: { cantidad: r3(ei.cantidad + compras.cantidad + produccion.cantidad - ef.cantidad), valor: r2(ei.valor + compras.valor + produccion.valor - ef.valor) },
  };
}
export const CONCEPTOS = [["ei", "Existencia inicial"], ["compras", "Compras"], ["produccion", "Producción (neta)"], ["ef", "Existencia final"], ["cmv", "Costo de mercadería vendida"]] as const;
