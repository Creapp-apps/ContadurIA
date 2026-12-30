/**
 * Cuánto de cada compra está facturado. Una compra puede tener varias facturas y una factura cubrir varias compras:
 * por eso se comparan los totales de cada grupo conectado.
 */
export type Grupo = { ordenes: string[]; facturas: string[]; comprado: number; facturado: number; falta: number };
export type Cierre = { pedido_id: string; nota: string; facturado: number; comprado: number };
export type EstadoFactura = "sin" | "falta" | "sobra" | "ok" | "aceptada";

const r2 = (n: number) => Math.round(n * 100) / 100;

export function grupos(pedidos: { id: string; total: number }[], facturas: { id: string; total: number }[], vinculos: { pedido_id: string; comprobante_id: string }[]): Map<string, Grupo> {
  const total = new Map(pedidos.map((p) => [p.id, Number(p.total)])), monto = new Map(facturas.map((f) => [f.id, Number(f.total)]));
  const validos = vinculos.filter((v) => total.has(v.pedido_id) && monto.has(v.comprobante_id));
  const salida = new Map<string, Grupo>();
  for (const p of pedidos) {
    if (salida.has(p.id)) continue;
    const ordenes = new Set([p.id]), suyas = new Set<string>();
    for (let antes = -1; antes !== ordenes.size + suyas.size;) {
      antes = ordenes.size + suyas.size;
      for (const v of validos) if (ordenes.has(v.pedido_id) || suyas.has(v.comprobante_id)) { ordenes.add(v.pedido_id); suyas.add(v.comprobante_id); }
    }
    const comprado = r2([...ordenes].reduce((s, id) => s + total.get(id)!, 0)), facturado = r2([...suyas].reduce((s, id) => s + monto.get(id)!, 0));
    const g = { ordenes: [...ordenes], facturas: [...suyas], comprado, facturado, falta: r2(comprado - facturado) };
    for (const id of ordenes) salida.set(id, g);
  }
  return salida;
}

export function estadoFactura(g: Grupo, cierre: Cierre | undefined): EstadoFactura {
  if (!g.facturas.length) return "sin";
  if (Math.abs(g.falta) <= 1) return "ok";
  if (cierre && Math.abs(cierre.facturado - g.facturado) <= 1 && Math.abs(cierre.comprado - g.comprado) <= 1) return "aceptada";
  return g.falta > 0 ? "falta" : "sobra";
}
