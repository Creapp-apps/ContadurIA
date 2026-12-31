// Seguimiento y desempeño de un proveedor (PROV-003). Solo lee: no modifica datos históricos.
import { diasEntre } from "@/lib/fechas";

/** Con menos casos que estos, el indicador no se muestra. */
export const MINIMO = 5;
/** Pesos de la confiabilidad general. «Cumplimiento» es en cantidad: el plazo ya pesa aparte. */
export const PESOS = { plazo: 40, cantidad: 30, calidad: 20, reclamos: 10 };
const Z95 = 1.645;

export type PedidoDesempeno = {
  id: string; numero: number; fecha: string; estado: string; total: number;
  fecha_despacho: string | null; fecha_recepcion: string | null;
  plazo_comprometido?: number | null; fecha_comprometida?: string | null;
  items: { cantidad: number; cantidad_recibida: number | null; en_stock: boolean }[];
  controles: { aprobadas: number | null; rechazadas: number; reclamo: string | null; controlado_at: string | null; resuelto_at: string | null }[];
};

/** `valor` es null cuando la base de casos no llega al mínimo. */
export type Indicador = { valor: number | null; n: number };

const suma = (v: number[]) => v.reduce((s, x) => s + x, 0);
const promedio = (v: number[]) => suma(v) / v.length;
const indicador = (n: number, calcular: () => number): Indicador => ({ n, valor: n >= MINIMO ? calcular() : null });

export function mesesAtras(hoy: string, meses: number) {
  const [a, m, d] = hoy.split("-").map(Number);
  const f = new Date(Date.UTC(a, m - 1 - meses, 1));
  const ultimo = new Date(Date.UTC(f.getUTCFullYear(), f.getUTCMonth() + 1, 0)).getUTCDate();
  f.setUTCDate(Math.min(d, ultimo));
  return f.toISOString().slice(0, 10);
}

/** Días reales del pedido a la llegada. Misma regla que la ficha: sin despacho cargado, la fecha de llegada no es confiable. */
const diasReales = (p: PedidoDesempeno) =>
  p.fecha_despacho && p.fecha_recepcion && p.fecha_despacho >= p.fecha && p.fecha_recepcion >= p.fecha ? diasEntre(p.fecha, p.fecha_recepcion) : null;

const recibidaDe = (i: PedidoDesempeno["items"][number]) => i.cantidad_recibida ?? i.cantidad;
// El atraso se mide con la primera recepción: lo que se reponga después no lo cambia.
const aTiempo = (p: PedidoDesempeno) => p.fecha_recepcion! <= p.fecha_comprometida!;
const completo = (p: PedidoDesempeno) => p.items.every((i) => recibidaDe(i) >= i.cantidad);

export function desempeno(todos: PedidoDesempeno[], desde: string) {
  const pedidos = todos.filter((p) => p.estado !== "anulado" && p.fecha >= desde);
  const recibidos = pedidos.filter((p) => p.estado === "recibido" && p.fecha_recepcion).sort((a, b) => a.fecha.localeCompare(b.fecha));

  const dias = recibidos.map(diasReales).filter((d): d is number => d != null);
  const orden = [...dias].sort((a, b) => a - b);
  const media = dias.length ? promedio(dias) : 0;
  const desvio = indicador(dias.length, () => Math.sqrt(suma(dias.map((d) => (d - media) ** 2)) / (dias.length - 1)));
  const plazo = {
    promedio: indicador(dias.length, () => media),
    mediana: indicador(dias.length, () => (orden[Math.floor((orden.length - 1) / 2)] + orden[Math.ceil((orden.length - 1) / 2)]) / 2),
    desvio,
    minimo: indicador(dias.length, () => orden[0]),
    maximo: indicador(dias.length, () => orden[orden.length - 1]),
    prudencial: indicador(dias.length, () => Math.ceil(media + Z95 * desvio.valor!)),
  };

  const conFecha = recibidos.filter((p) => p.fecha_comprometida);
  const enPlazo = conFecha.filter(aTiempo);
  const tarde = conFecha.filter((p) => !aTiempo(p));
  const items = recibidos.flatMap((p) => p.items);
  const pedidas = suma(items.map((i) => i.cantidad));
  const cumplimiento = {
    plazo: { ...indicador(conFecha.length, () => (enPlazo.length / conFecha.length) * 100), hechos: enPlazo.length },
    cantidad: indicador(recibidos.length, () => (suma(items.map((i) => Math.min(recibidaDe(i), i.cantidad))) / pedidas) * 100),
    integral: indicador(conFecha.length, () => (enPlazo.filter(completo).length / conFecha.length) * 100),
    demora: indicador(conFecha.length, () => (tarde.length ? promedio(tarde.map((p) => diasEntre(p.fecha_comprometida!, p.fecha_recepcion!))) : 0)),
  };

  const controlados = pedidos.filter((p) => p.controles.some((c) => c.aprobadas != null));
  const controles = pedidos.flatMap((p) => p.controles).filter((c) => c.aprobadas != null);
  const unidades = suma(controles.map((c) => Number(c.aprobadas) + c.rechazadas));
  const defectuosas = suma(controles.map((c) => c.rechazadas));
  const reclamos = controles.filter((c) => c.reclamo);
  const resueltos = reclamos.filter((c) => c.reclamo !== "abierto");
  const conTiempo = resueltos.filter((c) => c.controlado_at && c.resuelto_at);
  const calidad = {
    unidades, defectuosas,
    porcentaje: indicador(controlados.length, () => (unidades ? (defectuosas / unidades) * 100 : 0)),
    reclamos: reclamos.length,
    resueltos: resueltos.length,
    resolucion: conTiempo.length ? promedio(conTiempo.map((c) => (Date.parse(c.resuelto_at!) - Date.parse(c.controlado_at!)) / 86_400_000)) : null,
  };

  const { plazo: ep } = cumplimiento, c = cumplimiento.cantidad.valor, q = calidad.porcentaje.valor;
  const confiabilidad = ep.valor == null || c == null || q == null ? null
    : (PESOS.plazo * ep.valor + PESOS.cantidad * c + PESOS.calidad * (100 - q) + PESOS.reclamos * (reclamos.length ? (resueltos.length / reclamos.length) * 100 : 100)) / 100;

  // Evolución: promedio de días reales y prometidos por mes del pedido.
  const meses = new Map<string, { real: number[]; prometido: number[] }>();
  for (const p of recibidos) {
    const d = diasReales(p);
    if (d == null) continue;
    const m = meses.get(p.fecha.slice(0, 7)) ?? { real: [], prometido: [] };
    m.real.push(d);
    if (p.plazo_comprometido != null) m.prometido.push(p.plazo_comprometido);
    meses.set(p.fecha.slice(0, 7), m);
  }
  const evolucion = [...meses].map(([mes, m]) => ({ mes, real: promedio(m.real), prometido: m.prometido.length ? promedio(m.prometido) : null }));

  return { pedidos, recibidos, dias, plazo, cumplimiento, calidad, confiabilidad, evolucion, ultima: recibidos.at(-1)?.fecha ?? null };
}

/** Reparte los plazos en cuatro tramos a partir del informado. */
export function distribucion(dias: number[], informado: number | null) {
  const p = informado ?? 7;
  const tramos = [
    { etiqueta: `Hasta ${p} días`, hasta: p }, { etiqueta: `${p + 1} a ${p + 3} días`, hasta: p + 3 },
    { etiqueta: `${p + 4} a ${p + 7} días`, hasta: p + 7 }, { etiqueta: `Más de ${p + 7} días`, hasta: Infinity },
  ];
  return tramos.map((t, i) => {
    const n = dias.filter((d) => d <= t.hasta && (i === 0 || d > tramos[i - 1].hasta)).length;
    return { etiqueta: t.etiqueta, n, porcentaje: dias.length ? (n / dias.length) * 100 : 0 };
  });
}

export type Etapa = "proceso" | "camino" | "recibido" | "control";
/** En qué etapa está un pedido que todavía no terminó; null si ya entró todo. */
export function etapaDe(p: PedidoDesempeno): Etapa | null {
  if (p.estado === "borrador" || p.estado === "confirmado") return "proceso";
  if (p.estado === "en_camino") return "camino";
  if (p.estado !== "recibido") return null;
  if (p.controles.some((c) => c.aprobadas == null)) return "control";
  return p.controles.length === 0 && p.items.some((i) => !i.en_stock && recibidaDe(i) > 0) ? "recibido" : null;
}
