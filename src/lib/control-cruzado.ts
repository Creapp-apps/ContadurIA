/** Controles cruzados de una compra: pedido contra factura y pagos. Todo importe se calcula acá; la IA solo empareja renglones. */
export type ItemPedido = { descripcion: string; cantidad: number; precio: number }; // precio final por unidad, con IVA
export type ItemFactura = { descripcion: string; cantidad: number | null; precio_unitario: number | null; alicuota_iva: number | null; importe: number | null };
export type FacturaCruce = { nombre: string; tipo: string; fecha: string; total: number; neto: number | null; iva: number | null; percepciones: number | null; otros: number | null; items: ItemFactura[] };
export type Compra = { numero: number; fecha: string; total: number; envio: number };
export type Datos = {
  compras: Compra[]; items: ItemPedido[]; facturas: FacturaCruce[];
  /** Por cada renglón de factura (en orden), el índice del renglón pedido o null. */
  pares: (number | null)[];
  emite: string | null; condicionIva: string | null; pagado: number; enReclamo: number;
};
export type Hallazgo = { nivel: "error" | "aviso"; titulo: string; detalle: string };

const r2 = (n: number) => Math.round(n * 100) / 100;
const igual = (a: number, b: number) => Math.abs(a - b) <= 1;
const LETRA: Record<string, string> = { factura_a: "A", factura_b: "B", factura_c: "C", factura_m: "M" };

export function controlar(d: Datos, $: (n: number) => string): Hallazgo[] {
  const h: Hallazgo[] = [];
  const error = (titulo: string, detalle: string) => h.push({ nivel: "error", titulo, detalle });
  const aviso = (titulo: string, detalle: string) => h.push({ nivel: "aviso", titulo, detalle });
  const comprado = r2(d.compras.reduce((s, c) => s + c.total, 0)), envio = r2(d.compras.reduce((s, c) => s + c.envio, 0));
  const facturado = r2(d.facturas.reduce((s, f) => s + f.total, 0)), percepciones = r2(d.facturas.reduce((s, f) => s + (f.percepciones ?? 0), 0));

  if (!igual(facturado, comprado)) {
    const dif = r2(facturado - comprado), texto = `Factura ${$(facturado)}, compra ${$(comprado)}: ${dif > 0 ? "facturaron" : "faltan facturar"} ${$(Math.abs(dif))}.`;
    if (percepciones && igual(dif, percepciones)) aviso("La diferencia son percepciones", `${texto} Coincide con las percepciones de la factura.`);
    else if (envio && igual(dif, -envio)) aviso("El envío no está en la factura", `${texto} Coincide con el envío cargado en la compra.`);
    else if (envio && percepciones && igual(dif, percepciones - envio)) aviso("Diferencia por percepciones y envío", texto);
    else error("El total no coincide", texto);
  }

  for (const f of d.facturas) {
    if (f.neto != null) {
      const suma = r2(f.neto + (f.iva ?? 0) + (f.percepciones ?? 0) + (f.otros ?? 0));
      if (!igual(suma, f.total)) aviso("La factura no suma", `${f.nombre}: neto, IVA y percepciones dan ${$(suma)} y el total dice ${$(f.total)}. Revisá cómo se leyó.`);
    }
    if (d.condicionIva === "monotributo" && (f.tipo === "factura_a" || f.tipo === "factura_b")) error("Tipo de factura imposible", `El proveedor es monotributista y llegó ${f.nombre}: le corresponde factura C.`);
    else if (d.emite && LETRA[d.emite] && LETRA[f.tipo] && d.emite !== f.tipo) aviso("Otro tipo de factura", `El proveedor suele emitir ${LETRA[d.emite]} y esta es ${f.nombre}.`);
    if (d.compras.every((c) => f.fecha < c.fecha)) aviso("Factura anterior al pedido", `${f.nombre} es del ${f.fecha.split("-").reverse().join("/")}, antes de pedir la mercadería.`);
  }

  // Renglones: varios de la factura pueden corresponder a un mismo producto pedido.
  const renglones = d.facturas.flatMap((f) => f.items.map((i) => ({ ...i, factura: f })));
  if (!renglones.length) aviso("La factura no tiene renglones", "Solo se pudo comparar el total.");
  else {
    d.items.forEach((p, i) => {
      const suyos = renglones.filter((_, k) => d.pares[k] === i);
      if (!suyos.length) return void error("Falta en la factura", `${p.descripcion}: lo compraste y no aparece.`);
      const cantidad = suyos.reduce((s, x) => s + (x.cantidad ?? 0), 0);
      if (suyos.every((x) => x.cantidad != null) && Math.abs(cantidad - p.cantidad) > 0.001) error("La cantidad no coincide", `${p.descripcion}: llegaron ${p.cantidad} y facturaron ${r2(cantidad)}.`);
      // En A y M el precio viene sin IVA; en B y C ya lo incluye.
      const unitarios = suyos.flatMap((x) => x.precio_unitario == null ? [] : [x.factura.tipo === "factura_a" || x.factura.tipo === "factura_m" ? r2(x.precio_unitario * (1 + (x.alicuota_iva ?? 21) / 100)) : x.precio_unitario]);
      const caro = unitarios.find((u) => !igual(u, p.precio));
      if (caro != null) error("El precio no coincide", `${p.descripcion}: pactado ${$(p.precio)} y facturado ${$(caro)} por unidad, con IVA.`);
    });
    renglones.forEach((x, k) => {
      if (d.pares[k] != null) return;
      if ((x.importe ?? 0) < 0) aviso("Bonificación en la factura", `${x.descripcion}: ${$(x.importe!)}.`);
      else aviso("Está facturado y no lo pediste", `${x.descripcion}${x.importe ? ` · ${$(x.importe)}` : ""}.`);
    });
  }

  if (d.pagado > comprado + 1) error("Pagaste de más", `Pagado ${$(d.pagado)} sobre una compra de ${$(comprado)}.`);
  else if (d.pagado < comprado - 1) aviso("Falta pagar", `${$(r2(comprado - d.pagado))} de ${$(comprado)}.`);
  if (d.enReclamo > 0) aviso("Hay piezas en reclamo", `${d.enReclamo} sin resolver: si no las reponen, pedí la nota de crédito.`);
  return h.sort((a, b) => (a.nivel === b.nivel ? 0 : a.nivel === "error" ? -1 : 1));
}

const clave = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/** Empareja lo que está escrito igual. Lo que queda en null puede necesitar a la IA. */
export const paresExactos = (pedidos: string[], factura: string[]) => factura.map((f) => { const i = pedidos.findIndex((p) => clave(p) === clave(f)); return i < 0 ? null : i; });
