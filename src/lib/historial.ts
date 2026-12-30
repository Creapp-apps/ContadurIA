import { CONDICIONES_SIN_DISCRIMINAR } from "@/lib/campos";
import { sinIva } from "@/lib/iva";
import { formatPesos } from "@/lib/pesos";

type Dato = Record<string, unknown>;
export type FilaAuditoria = { id: number; created_at: string; user_id: string | null; tabla: string; operacion: string; anterior: unknown; posterior: unknown; cambios: unknown };
export type Tipo = "creado" | "estado" | "deuda" | "anulado" | "agregado" | "quitado" | "modificado" | "recibido" | "dato" | "total" | "pago" | "alerta";
/** `de`/`a` se muestran como antes → después; `valor` es el número crudo del total, para graficarlo. */
export type Detalle = { tipo: Tipo; titulo: string; de?: string; a?: string; valor?: { de: number; a: number } };
export type Suceso = { id: number; cuando: string; quien: string; detalles: Detalle[] };

const ESTADO: Record<string, string> = { borrador: "En proceso", confirmado: "En proceso", en_camino: "En camino", recibido: "Recibido", anulado: "Anulado" };
const num = (v: unknown) => Number(v ?? 0).toLocaleString("es-AR", { maximumFractionDigits: 3 });
const plata = (v: unknown) => formatPesos(Number(v ?? 0));
const fecha = (v: unknown) => String(v ?? "").split("-").reverse().join("/");
const texto = (v: unknown) => (v ? `«${String(v)}»` : "vacío");
const nombre = (i: Dato) => `${i.descripcion}${i.color ? ` (${i.color})` : ""}`;

/**
 * Traduce el registro de auditoría de un pedido a frases. Una transacción = un suceso.
 * Al guardar, la base borra los ítems y los vuelve a cargar: por eso se comparan los de antes con los de después.
 */
export function historialPedido(filas: FilaAuditoria[], autores: Map<string, string>, proveedores: Map<string, string>, condicion: string | null): Suceso[] {
  const discrimina = !CONDICIONES_SIN_DISCRIMINAR.includes(condicion ?? "");
  const precio = (i: Dato) => plata(discrimina ? sinIva(Number(i.precio_unitario), Number(i.iva_alicuota)) : i.precio_unitario);

  const grupos = new Map<string, FilaAuditoria[]>();
  for (const f of [...filas].sort((a, b) => a.id - b.id)) {
    const k = `${f.created_at}|${f.user_id}`;
    grupos.set(k, [...(grupos.get(k) ?? []), f]);
  }

  return [...grupos.values()].flatMap((g) => {
    const d: Detalle[] = [];
    const pedido = g.filter((f) => f.tabla === "pedidos_compra");
    const creado = pedido.some((f) => f.operacion === "INSERT");

    // Valor inicial y final de cada campo: los totales pasan por valores intermedios que no interesan.
    const campos = new Map<string, { de: unknown; a: unknown }>();
    for (const f of pedido) for (const [k, v] of Object.entries((f.operacion === "UPDATE" ? f.cambios : null) ?? {}) as [string, { de: unknown; a: unknown }][]) campos.set(k, { de: campos.has(k) ? campos.get(k)!.de : v.de, a: v.a });
    const cambio = (k: string) => { const c = campos.get(k); return c && JSON.stringify(c.de) !== JSON.stringify(c.a) ? c : null; };

    const items = g.filter((f) => f.tabla === "pedido_items");
    const imps = g.filter((f) => f.tabla === "impuestos_pedido");

    // Movimientos de plata (el pago pendiente es solo el saldo: no es un movimiento).
    for (const f of g.filter((x) => x.tabla === "controles_calidad")) {
      const antes = f.anterior as Dato | null, ahora = f.posterior as Dato | null;
      if (!ahora) continue;
      const que = String(ahora.descripcion);
      if (!antes) d.push({ tipo: "estado", titulo: `Envió a control de calidad: ${num(ahora.cantidad)} × ${que}` });
      else if (antes.aprobadas == null && ahora.aprobadas != null) {
        if (Number(ahora.aprobadas) > 0) d.push({ tipo: "recibido", titulo: `Control OK: ${num(ahora.aprobadas)} × ${que} al stock${ahora.fecha_stock ? ` el ${String(ahora.fecha_stock).split("-").reverse().join("/")}` : ""}` });
        if (ahora.fecha_nota) d.push({ tipo: "alerta", titulo: `⚠ Fecha de stock anterior a la llegada: «${String(ahora.fecha_nota)}»` });
        if (Number(ahora.rechazadas) > 0) d.push({ tipo: "quitado", titulo: `Reclamo: ${num(ahora.rechazadas)} × ${que} (${ahora.motivo})` });
      } else if (antes.reclamo === "abierto" && ahora.reclamo === "abierto" && Number(ahora.repuestas ?? 0) > Number(antes.repuestas ?? 0)) {
        d.push({ tipo: "recibido", titulo: `Reposición parcial: ${num(Number(ahora.repuestas) - Number(antes.repuestas ?? 0))} × ${que} al stock` });
      } else if (antes.reclamo === "abierto" && (Number(antes.rechazadas) !== Number(ahora.rechazadas) || (ahora.reclamo === "abierto" && antes.motivo !== ahora.motivo))) {
        d.push({ tipo: "modificado", titulo: `Corrigió el reclamo de ${que}${ahora.motivo ? ` (${ahora.motivo})` : ""}`, de: num(antes.rechazadas), a: num(ahora.rechazadas) });
      } else if (antes.reclamo === "abierto" && ahora.reclamo !== "abierto") d.push({ tipo: "recibido", titulo: `Cerró el reclamo de ${que}: ${ahora.reclamo === "repuesto" ? "lo repusieron" : ahora.reclamo === "perdida" ? "quedó como pérdida" : "devolvieron la plata"}` });
    }
    for (const f of g.filter((x) => x.tabla === "reclamo_salidas")) {
      const s = (f.posterior ?? f.anterior) as Dato | null;
      if (!s) continue;
      const borrada = f.operacion === "DELETE", liq = s.tipo === "liquidacion";
      const que = `${num(s.cantidad)} fallad${Number(s.cantidad) === 1 ? "a" : "as"}`;
      if (liq) d.push({ tipo: "alerta", titulo: borrada ? `⚠ Deshizo el pase a liquidación de ${que}` : `⚠ Pasó ${que} a liquidación: «${String(s.nota)}»` });
      else d.push({ tipo: "dato", titulo: borrada ? `Borró una salida de ${que}` : `${s.tipo === "vendido" ? "Vendió" : s.tipo === "regalado" ? "Regaló" : "Tiró"} ${que}${s.nota ? `: ${String(s.nota)}` : ""}` });
    }
    for (const f of g.filter((x) => x.tabla === "factura_pedido")) d.push({ tipo: "dato", titulo: f.operacion === "DELETE" ? "Quitó una factura de la orden" : "Vinculó una factura a la orden" });
    for (const f of g.filter((x) => x.tabla === "factura_cierres" && x.operacion === "INSERT")) {
      const c = f.posterior as Dato;
      d.push({ tipo: "alerta", titulo: `⚠ Aceptó una factura que no coincide (${plata(c.facturado)} de ${plata(c.comprado)}): «${String(c.nota)}»` });
    }
    for (const f of g.filter((x) => x.tabla === "pagos")) {
      const antes = f.anterior as Dato | null, ahora = f.posterior as Dato;
      if (ahora?.estado === "pagado" && antes?.estado !== "pagado") d.push({ tipo: "pago", titulo: `Registró un pago${ahora.observaciones ? `: ${ahora.observaciones}` : ""}`, a: plata(ahora.monto) });
      else if (antes?.estado === "pagado" && ahora?.estado === "anulado") d.push({ tipo: "pago", titulo: `Anuló el pago${antes.observaciones ? `: ${antes.observaciones}` : ""}`, de: plata(antes.monto) });
    }

    if (creado) {
      const n = items.filter((f) => f.operacion === "INSERT").length;
      d.push({ tipo: "creado", titulo: `Creó el pedido con ${n} ${n === 1 ? "producto" : "productos"}` });
      // El total con el que nació: punto de partida del gráfico.
      const t = cambio("total");
      if (t) d.push({ tipo: "total", titulo: "Total inicial", a: plata(t.a), valor: { de: Number(t.a), a: Number(t.a) } });
    } else {
      let c;
      if ((c = cambio("estado"))) d.push(c.a === "confirmado" ? { tipo: "deuda", titulo: "Confirmó la compra: se generó la deuda" } : c.a === "anulado" ? { tipo: "anulado", titulo: "Anuló el pedido" }
        : { tipo: "estado", titulo: "Cambió el estado", de: ESTADO[String(c.de)] ?? String(c.de), a: ESTADO[String(c.a)] ?? String(c.a) });
      const dato = (titulo: string, de: string, a: string) => d.push({ tipo: "dato", titulo, de, a });
      if ((c = cambio("proveedor_id"))) dato("Proveedor", proveedores.get(String(c.de)) ?? "otro", proveedores.get(String(c.a)) ?? "otro");
      if ((c = cambio("correccion_proveedor")) && c.a) d.push({ tipo: "dato", titulo: `Corrigió el proveedor: ${c.a}` });
      if ((c = cambio("fecha"))) dato("Fecha", fecha(c.de), fecha(c.a));
      for (const [campo, titulo] of [["fecha_despacho", "Fecha de despacho"], ["fecha_recepcion", "Fecha de llegada"]] as const) {
        if ((c = cambio(campo)) && c.a) d.push({ tipo: "dato", titulo, de: c.de ? fecha(c.de) : "sin cargar", a: fecha(c.a) });
      }
      if ((c = cambio("envio_proveedor"))) dato("Envío", plata(c.de), plata(c.a));
      if ((c = cambio("otros_cargos"))) dato("Otros cargos", plata(c.de), plata(c.a));
      if ((c = cambio("condicion_iva"))) d.push({ tipo: "dato", titulo: "Condición de IVA del proveedor" });
      if ((c = cambio("observaciones"))) dato("Observaciones", texto(c.de), texto(c.a));

      if ((c = cambio("correcciones"))) {
        const fila = g.find((x) => x.tabla === "pedidos_compra" && (x.posterior as Dato | null)?.correccion);
        d.unshift({ tipo: "alerta", titulo: `⚠ Corrección justificada: «${String((fila?.posterior as Dato | undefined)?.correccion ?? "sin texto")}»` });
      }
      if ((c = cambio("motivo_saldo")) && c.a) d.push({ tipo: "deuda", titulo: `Recibió con saldo pendiente: ${c.a}` });

      // Recepción: los ítems se actualizan con lo que llegó.
      for (const f of items.filter((x) => x.operacion === "UPDATE")) {
        const i = f.posterior as Dato;
        if (i.cantidad_recibida != null && (f.anterior as Dato).cantidad_recibida !== i.cantidad_recibida) d.push({ tipo: "recibido", titulo: `Recibió ${nombre(i)}: ${num(i.cantidad_recibida)} de ${num(i.cantidad)}` });
      }

      const antes = items.filter((f) => f.operacion === "DELETE").map((f) => f.anterior as Dato);
      for (const n of items.filter((f) => f.operacion === "INSERT").map((f) => f.posterior as Dato)) {
        const j = antes.findIndex((a) => nombre(a) === nombre(n));
        if (j < 0) { d.push({ tipo: "agregado", titulo: `Agregó ${num(n.cantidad)} × ${nombre(n)}`, a: precio(n) }); continue; }
        const a = antes.splice(j, 1)[0];
        const mod = (campo: string, de: string, hasta: string) => { if (de !== hasta) d.push({ tipo: "modificado", titulo: `${nombre(n)} · ${campo}`, de, a: hasta }); };
        mod("cantidad", num(a.cantidad), num(n.cantidad));
        // En dólares los pesos se mueven solos con cada pago: solo es un cambio si cambió el precio en US$.
        if (n.precio_usd == null || a.precio_usd !== n.precio_usd) mod("precio", precio(a), precio(n));
        mod("IVA", `${num(a.iva_alicuota)}%`, `${num(n.iva_alicuota)}%`);
      }
      for (const a of antes) d.push({ tipo: "quitado", titulo: `Quitó ${num(a.cantidad)} × ${nombre(a)}` });

      const clave = (i: Dato) => `${i.tipo}|${i.descripcion ?? ""}|${Number(i.monto)}|${i.recuperable}`;
      const impAntes = imps.filter((f) => f.operacion === "DELETE").map((f) => f.anterior as Dato);
      for (const n of imps.filter((f) => f.operacion === "INSERT").map((f) => f.posterior as Dato)) {
        const j = impAntes.findIndex((a) => clave(a) === clave(n));
        if (j < 0) d.push({ tipo: "agregado", titulo: "Cargó un impuesto", a: plata(n.monto) }); else impAntes.splice(j, 1);
      }
      for (const a of impAntes) d.push({ tipo: "quitado", titulo: `Quitó un impuesto de ${plata(a.monto)}` });

      if ((c = cambio("total"))) d.push({ tipo: "total", titulo: "Total", de: plata(c.de), a: plata(c.a), valor: { de: Number(c.de), a: Number(c.a) } });
    }

    // Guardar sin tocar nada no es un suceso.
    return d.length ? [{ id: g[0].id, cuando: g[0].created_at, quien: autores.get(g[0].user_id ?? "") ?? "Sistema", detalles: d }] : [];
  }).reduce<Suceso[]>((lista, s) => {
    // Confirmar y despachar son dos transacciones de un mismo gesto: se muestran juntas.
    const ant = lista[lista.length - 1];
    const soloEstado = (x: Suceso) => x.detalles.every((t) => t.tipo === "estado" || t.tipo === "deuda");
    if (ant && ant.quien === s.quien && soloEstado(ant) && soloEstado(s) && Date.parse(s.cuando) - Date.parse(ant.cuando) < 10_000)
      lista[lista.length - 1] = { ...s, detalles: [...ant.detalles, ...s.detalles] };
    else lista.push(s);
    return lista;
  }, []).reverse();
}
