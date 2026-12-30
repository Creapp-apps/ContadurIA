import { formatPesos } from "./pesos";
import { nombreDolar, type ReglaDolar } from "./regla-dolar";

const usd = (n: number) => "US$ " + n.toLocaleString("es-AR", { maximumFractionDigits: 2 });

/** El total como se le dice al proveedor. En dólares, envío y cargos van aparte porque son en pesos. */
export function totalOrden(o: { moneda: "ARS" | "USD"; total: number; envio: number; otros: number; impuestos: number }) {
  if (o.moneda !== "USD") return formatPesos(o.total);
  const pesos = o.envio + o.otros + o.impuestos;
  return usd(o.total) + (pesos > 0 ? ` + ${formatPesos(pesos)} en pesos` : "");
}

export const leyendaDolar = (r: ReglaDolar) =>
  `Precios en dólares, a pagar en pesos al ${r.tipo === "acordado" && r.acordado ? `dólar acordado de ${formatPesos(r.acordado)}` : `${nombreDolar(r)} del día de pago`}.`;
