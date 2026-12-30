/** El paso a paso de un reclamo, leído del registro de cambios: qué llegó, qué se hizo con lo fallado y cómo terminó. */
export type Paso = { tipo: "estado" | "recibido" | "quitado" | "modificado" | "alerta" | "pago" | "dato"; titulo: string; de?: string; a?: string };
type Fila = Record<string, unknown>;

const n = (v: unknown) => Number(v ?? 0);
const num = (v: unknown) => n(v).toLocaleString("es-AR", { maximumFractionDigits: 3 });
const dia = (v: unknown) => String(v ?? "").split("-").reverse().join("/");

export function pasosReclamo(antes: Fila | null, ahora: Fila | null, plata: (n: number) => string): Paso[] {
  if (!ahora) return [];
  const que = String(ahora.descripcion), x = (c: number) => `${num(c)} × ${que}`;
  if (!antes) return [{ tipo: "estado", titulo: `Envió a control de calidad: ${x(n(ahora.cantidad))}` }];
  const d: Paso[] = [];

  if (antes.aprobadas == null && ahora.aprobadas != null) {
    if (n(ahora.aprobadas) > 0) d.push({ tipo: "recibido", titulo: `Control OK: ${x(n(ahora.aprobadas))} al stock${ahora.fecha_stock ? ` el ${dia(ahora.fecha_stock)}` : ""}` });
    if (ahora.fecha_nota) d.push({ tipo: "alerta", titulo: `⚠ Fecha de stock anterior a la llegada: «${String(ahora.fecha_nota)}»` });
    if (n(ahora.rechazadas) > 0) d.push({ tipo: "quitado", titulo: `Reclamo: ${x(n(ahora.rechazadas))} (${ahora.motivo})` });
    return d;
  }
  if (antes.reclamo !== "abierto") return d;

  // Qué se hizo con las falladas que salen del reclamo, y quién pagó la vuelta.
  const falladas = (c: number) => {
    const cuantas = c === 1 ? "la fallada" : `las ${num(c)} falladas`;
    if (n(ahora.en_fallado) > n(antes.en_fallado)) d.push({ tipo: "dato", titulo: `Te quedaste con ${cuantas}: ${c === 1 ? "queda" : "quedan"} en stock fallado` });
    else if (ahora.destino === "devuelto") {
      const envio = n(ahora.envio_devolucion) - n(antes.envio_devolucion);
      if (ahora.reclamo === "perdida") d.push({ tipo: "dato", titulo: `No ${c === 1 ? "quedó" : "quedaron"} ${cuantas}${envio > 0 ? ` · pagaste el envío (${plata(envio)})` : ""}` });
      else d.push({ tipo: "dato", titulo: `Devolviste ${cuantas} · ${envio > 0 ? `el envío lo pagaste vos (${plata(envio)})` : "envío a cargo del proveedor"}` });
    }
  };
  const pendientes = n(antes.rechazadas) - n(antes.repuestas) - n(antes.reposicion_por_revisar);
  const enviadas = n(ahora.reposicion_por_revisar) - n(antes.reposicion_por_revisar);
  const aprobadas = n(ahora.repuestas) - n(antes.repuestas);

  if (enviadas > 0) {
    d.push({ tipo: "estado", titulo: `Te repusieron ${x(enviadas)}: pasan a control de calidad` });
    falladas(enviadas);
  } else if (enviadas < 0) {
    if (aprobadas > 0) d.push({ tipo: "recibido", titulo: `Control de la reposición: ${x(aprobadas)} al stock` });
    const mal = -enviadas - aprobadas;
    const motivo = String(ahora.reclamo_nota ?? "").replace(/^Reposición fallada \([^)]*\): /, "");
    if (mal > 0) d.push({ tipo: "quitado", titulo: `Reposición fallada: ${x(mal)} siguen en reclamo${motivo ? ` (${motivo})` : ""}` });
    if (ahora.reclamo === "repuesto") d.push({ tipo: "recibido", titulo: `Cerró el reclamo de ${que}: repuesto completo` });
  } else if (aprobadas > 0) d.push({ tipo: "recibido", titulo: `Reposición: ${x(aprobadas)} al stock` }); // reclamos anteriores al doble control

  if (ahora.reclamo === "reintegrado") {
    const detalle = [String(ahora.reintegro_medio ?? "").toLowerCase(), ahora.reintegro_fecha ? dia(ahora.reintegro_fecha) : ""].filter(Boolean).join(", ");
    d.push({ tipo: "pago", titulo: `Te devolvieron ${ahora.reintegro_monto != null ? plata(n(ahora.reintegro_monto)) : "la plata"} por ${x(pendientes)}${detalle ? ` (${detalle})` : ""}` });
    falladas(pendientes);
  } else if (ahora.reclamo === "perdida") {
    d.push({ tipo: "quitado", titulo: `Pérdida: ${x(pendientes)}` });
    falladas(pendientes);
  } else if (ahora.reclamo === "repuesto" && enviadas === 0) {
    d.push({ tipo: "recibido", titulo: `Cerró el reclamo de ${que}: repuesto completo` });
  } else if (!d.length && (n(antes.rechazadas) !== n(ahora.rechazadas) || antes.motivo !== ahora.motivo)) {
    d.push({ tipo: "modificado", titulo: `Corrigió el reclamo de ${que}${ahora.motivo ? ` (${ahora.motivo})` : ""}`, de: num(antes.rechazadas), a: num(ahora.rechazadas) });
  }
  return d;
}
