/** El detalle de un pago se guarda como «Pago total · Seña · Efectivo». El tipo dice cómo estaba la cuenta ese día:
 *  si después se sumó un envío y quedó saldo, no puede seguir mostrándose «Pago total». */
export function partesPago(motivo: string, saldado: boolean, conTipo = true) {
  return motivo.split(" · ")
    .filter((p) => conTipo || (p !== "Pago total" && p !== "Pago parcial"))
    .map((p) => (p === "Pago total" && !saldado ? "Pago parcial" : p));
}
