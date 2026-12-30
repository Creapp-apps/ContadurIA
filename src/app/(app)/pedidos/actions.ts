"use server";
import { reglaDolar, type ReglaDolar } from "@/lib/regla-dolar";
import { DESPACHO_ANTES, despachoInvalido, hoyAR } from "@/lib/fechas";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getContext } from "@/lib/auth";
import { CONDICIONES_SIN_DISCRIMINAR } from "@/lib/campos";
import { sinIva } from "@/lib/iva";

export type Resultado = { ok: true; id?: string } | { ok: false; error: string };

const item = z.object({
  producto_id: z.string().nullable(),
  codigo_proveedor: z.string(),
  descripcion: z.string().trim().min(1, "Cada ítem necesita una descripción."),
  color: z.string(),
  precio_unitario: z.number().min(0, "El precio no puede ser negativo."),
  cantidad: z.number().positive("La cantidad debe ser mayor a cero."),
  iva_alicuota: z.number().min(0).max(100),
  iva_recuperable: z.boolean(),
  precio_usd: z.number().min(0).nullable(),
});
const impuesto = z.object({
  tipo: z.enum(["iva", "percepcion_iva", "percepcion_iibb", "percepcion_ganancias", "otro"]),
  descripcion: z.string(),
  monto: z.number().positive("El monto del impuesto debe ser mayor a cero."),
  recuperable: z.boolean(),
});
const pedido = z.object({
  id: z.string().nullable(),
  proveedor_id: z.uuid("Elegí un proveedor."),
  fecha: z.string(),
  condicion_iva: z.string(),
  envio_proveedor: z.number().min(0),
  otros_cargos: z.number().min(0),
  observaciones: z.string(),
  moneda: z.enum(["ARS", "USD"]),
  cotizacion: z.number().positive("Falta la cotización del dólar.").nullable(),
  items: z.array(item).min(1, "Cargá al menos un ítem."),
  impuestos: z.array(impuesto),
});

export async function guardarPedido(payload: unknown): Promise<Resultado> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return { ok: false, error: "Tu rol solo permite ver los datos." };
  const p = pedido.safeParse(payload);
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const { id, ...data } = p.data;
  // El IVA de cada ítem es recuperable salvo que el proveedor sea monotributo, exento o consumidor final (sin crédito fiscal).
  // Lo decide la condición del proveedor, no la pantalla.
  const recuperable = !CONDICIONES_SIN_DISCRIMINAR.includes(data.condicion_iva);
  data.items = data.items.map((i) => ({ ...i, iva_recuperable: recuperable }));
  // Correr la fecha del pedido no puede dejar el despacho antes de que se pidiera.
  if (id && data.fecha) {
    const { data: previo } = await ctx.supabase.from("pedidos_compra").select("fecha, fecha_despacho").eq("id", id).maybeSingle();
    if (previo && previo.fecha !== data.fecha && despachoInvalido(previo.fecha_despacho, data.fecha)) return { ok: false, error: DESPACHO_ANTES };
  }
  const { data: nuevo, error } = await ctx.supabase.rpc("guardar_pedido", {
    p_id: (id ?? null) as unknown as string, // null = pedido nuevo
    p_data: { ...data, org_id: ctx.orgId, fecha: data.fecha || null },
  });
  if (error) return { ok: false, error: error.message.length < 140 ? error.message : "No pudimos guardar el pedido." };
  revalidatePath("/pedidos"); revalidatePath("/pipeline");
  return { ok: true, id: nuevo };
}

const TRANSICIONES: Record<string, string[]> = {
  borrador: ["confirmado", "anulado"],
  confirmado: ["en_camino", "anulado"],
  en_camino: ["anulado"],
};

export async function cambiarEstadoPedido(id: string, nuevo: string): Promise<Resultado> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return { ok: false, error: "Tu rol solo permite ver los datos." };
  const { data: actual } = await ctx.supabase.from("pedidos_compra").select("estado").eq("id", id).maybeSingle();
  if (!actual) return { ok: false, error: "El pedido no existe." };
  if (!TRANSICIONES[actual.estado]?.includes(nuevo)) return { ok: false, error: `No se puede pasar de ${actual.estado} a ${nuevo}.` };
  const { error } = await ctx.supabase.from("pedidos_compra").update({ estado: nuevo as "confirmado" }).eq("id", id);
  if (error) return { ok: false, error: "No pudimos cambiar el estado." };
  revalidatePath("/pedidos"); revalidatePath("/pipeline"); revalidatePath(`/pedidos/${id}`); revalidatePath("/pagos");
  return { ok: true };
}

/** "En camino" es el momento en que se compromete la compra: ahí nace la deuda (la genera la base al confirmar). */
const fechaReal = z.iso.date("Revisá la fecha.").refine((f) => f <= hoyAR(), "La fecha no puede ser futura.");

const SIN_MOTIVO = "Escribí la justificación: hay una fecha fuera de lo normal o estás cambiando una ya guardada.";

export async function volverPedidos(ids: string[], motivo: string): Promise<Resultado> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return { ok: false, error: "Tu rol solo permite ver los datos." };
  if (!z.array(z.uuid()).min(1).max(100).safeParse(ids).success || motivo.trim().length < 5) return { ok: false, error: "Escribí por qué volvés atrás." };
  const fallos: string[] = [];
  for (const id of ids) {
    const { error } = await ctx.supabase.rpc("volver_pedido", { p_pedido: id, p_motivo: motivo });
    if (error) fallos.push(error.message.length < 140 ? error.message : "No pudimos volver atrás.");
  }
  revalidatePath("/pipeline"); revalidatePath("/pedidos"); revalidatePath("/pagos"); revalidatePath("/");
  return fallos.length ? { ok: false, error: [...new Set(fallos)].join(" ") } : { ok: true };
}

export async function fijarFechas(id: string, despacho: string | null, llegada: string | null, motivo = ""): Promise<Resultado> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return { ok: false, error: "Tu rol solo permite ver los datos." };
  const p = z.object({ id: z.uuid(), despacho: fechaReal.nullable(), llegada: fechaReal.nullable() }).safeParse({ id, despacho, llegada });
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  const { data: orden } = await ctx.supabase.from("pedidos_compra").select("fecha, fecha_despacho, fecha_recepcion, correcciones").eq("id", id).maybeSingle();
  if (!orden) return { ok: false, error: "El pedido no existe." };
  // Cambiar lo ya guardado, o cargar algo fuera de orden, se permite pero hay que explicarlo.
  const cambia = (!!orden.fecha_despacho && despacho !== orden.fecha_despacho) || (!!llegada && !!orden.fecha_recepcion && llegada !== orden.fecha_recepcion);
  const rara = [despacho, llegada].some((f) => f && f < orden.fecha) || (!!despacho && !!llegada && llegada < despacho);
  const nota = motivo.trim().slice(0, 400);
  if (despachoInvalido(despacho, orden.fecha, orden.fecha_despacho)) return { ok: false, error: DESPACHO_ANTES };
  if ((cambia || rara) && nota.length < 5) return { ok: false, error: SIN_MOTIVO };
  const { data, error } = await ctx.supabase.from("pedidos_compra").update({ fecha_despacho: despacho, ...(llegada ? { fecha_recepcion: llegada } : {}), ...(cambia || rara ? { correccion: nota, correcciones: orden.correcciones + 1 } : {}) })
    .eq("id", id).in("estado", ["en_camino", "recibido"]).select("id");
  if (error || !data.length) return { ok: false, error: "No pudimos guardar las fechas." };
  revalidatePath("/pipeline"); revalidatePath(`/pedidos/${id}`);
  return { ok: true };
}

export async function despacharPedido(id: string, envio: number, fecha: string = hoyAR()): Promise<Resultado> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return { ok: false, error: "Tu rol solo permite ver los datos." };
  const { data: actual } = await ctx.supabase.from("pedidos_compra").select("estado, fecha").eq("id", id).maybeSingle();
  if (!actual) return { ok: false, error: "El pedido no existe." };
  if (!z.number().min(0).safeParse(envio).success) return { ok: false, error: "Cargá el valor del envío para pasarlo a «En camino»." };
  const f = fechaReal.safeParse(fecha);
  if (!f.success) return { ok: false, error: f.error.issues[0].message };
  if (despachoInvalido(f.data, actual.fecha)) return { ok: false, error: DESPACHO_ANTES };
  // Primero el envío: así la deuda nace ya con ese importe.
  const { error } = await ctx.supabase.from("pedidos_compra").update({ envio_proveedor: envio, fecha_despacho: f.data }).eq("id", id).in("estado", ["borrador", "confirmado"]);
  if (error) return { ok: false, error: "No pudimos guardar el envío." };
  if (actual.estado === "borrador") {
    const r = await cambiarEstadoPedido(id, "confirmado");
    if (!r.ok) return r;
  }
  return cambiarEstadoPedido(id, "en_camino");
}

export async function guardarCostosEnvio(id: string, envio: number, otros: number): Promise<Resultado> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return { ok: false, error: "Tu rol solo permite ver los datos." };
  const p = z.tuple([z.uuid(), z.number().min(0), z.number().min(0)]).safeParse([id, envio, otros]);
  if (!p.success) return { ok: false, error: "Revisá los importes." };
  const { data, error } = await ctx.supabase.from("pedidos_compra").update({ envio_proveedor: envio, otros_cargos: otros })
    .eq("id", id).in("estado", ["borrador", "confirmado"]).select("id");
  if (error || !data?.length) return { ok: false, error: "No pudimos guardar: el pedido ya no está en proceso." };
  revalidatePath("/pedidos"); revalidatePath("/pipeline"); revalidatePath(`/pedidos/${id}`); revalidatePath("/pagos");
  return { ok: true };
}

function refrescarPagos(id: string) {
  revalidatePath("/pipeline"); revalidatePath("/pedidos"); revalidatePath(`/pedidos/${id}`); revalidatePath("/pagos"); revalidatePath("/");
}

export async function registrarPago(id: string, monto: number, motivo: string, cotizacion?: number): Promise<Resultado & { pagoId?: string }> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return { ok: false, error: "Tu rol solo permite ver los datos." };
  const p = z.object({ id: z.uuid(), monto: z.number().positive("Ingresá un monto mayor a cero."), motivo: z.string().trim().min(1, "Escribí el motivo del pago.").max(300, "El motivo es muy largo.") }).safeParse({ id, monto, motivo });
  if (!p.success) return { ok: false, error: p.error.issues[0].message };
  if (cotizacion !== undefined && !(cotizacion > 0)) return { ok: false, error: "Falta la cotización del dólar." };
  const { error } = await ctx.supabase.rpc("registrar_pago_pedido", { p_pedido: p.data.id, p_monto: p.data.monto, p_motivo: p.data.motivo, ...(cotizacion ? { p_cotizacion: cotizacion } : {}) });
  if (error) return { ok: false, error: error.message.length < 140 ? error.message : "No pudimos registrar el pago." };
  refrescarPagos(id);
  // La orden de pago se abre sola: hace falta saber cuál fue el movimiento recién cargado.
  const { data: ultimo } = await ctx.supabase.from("pagos").select("id").eq("pedido_id", p.data.id).eq("estado", "pagado").order("created_at", { ascending: false }).limit(1).maybeSingle();
  return { ok: true, pagoId: ultimo?.id };
}

/** Un movimiento mal cargado no se borra: queda anulado y el saldo vuelve. */
export async function anularMovimiento(pedidoId: string, pagoId: string): Promise<Resultado> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return { ok: false, error: "Tu rol solo permite ver los datos." };
  const { data, error } = await ctx.supabase.from("pagos").update({ estado: "anulado" }).eq("id", pagoId).eq("pedido_id", pedidoId).eq("estado", "pagado").select("id");
  if (error || !data?.length) return { ok: false, error: "No pudimos anular el movimiento." };
  refrescarPagos(pedidoId);
  return { ok: true };
}

export async function itemsPedido(id: string) {
  const ctx = await getContext();
  const { data } = await ctx.supabase.from("pedido_items").select("*").eq("pedido_id", id).order("id");
  return data ?? [];
}

export async function enviarAControl(id: string): Promise<Resultado> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return { ok: false, error: "Tu rol solo permite ver los datos." };
  const { error } = await ctx.supabase.rpc("enviar_a_control", { p_pedido: id });
  if (error) return { ok: false, error: error.message.length < 140 ? error.message : "No pudimos enviarlo a control." };
  revalidatePath("/pipeline"); revalidatePath("/control");
  return { ok: true };
}

/** Eliminar = anular. Lo recibido está bloqueado en la base y necesita su función, que además descuenta el stock. */
export async function eliminarPedido(id: string): Promise<Resultado> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return { ok: false, error: "Tu rol solo permite ver los datos." };
  if (!z.uuid().safeParse(id).success) return { ok: false, error: "Pedido inválido." };
  const { data: actual } = await ctx.supabase.from("pedidos_compra").select("estado").eq("id", id).maybeSingle();
  if (!actual) return { ok: false, error: "El pedido no existe." };
  if (actual.estado === "recibido") {
    const { error } = await ctx.supabase.rpc("eliminar_pedido", { p_pedido: id });
    if (error) return { ok: false, error: error.message.startsWith("Ya se vendieron") ? error.message : "No pudimos eliminar el pedido recibido." };
  } else if (actual.estado !== "anulado") {
    const r = await cambiarEstadoPedido(id, "anulado");
    if (!r.ok) return r;
  }
  revalidatePath("/pipeline"); revalidatePath("/pedidos"); revalidatePath(`/pedidos/${id}`); revalidatePath("/pagos"); revalidatePath("/stock"); revalidatePath("/");
  return { ok: true };
}

export async function corregirProveedor(id: string, proveedorId: string, motivo: string): Promise<Resultado> {
  const ctx = await getContext();
  if (!ctx.esAdmin) return { ok: false, error: "Solo el dueño o un administrador pueden corregir el proveedor." };
  if (!z.uuid().safeParse(id).success || !z.uuid().safeParse(proveedorId).success) return { ok: false, error: "Elegí el proveedor." };
  const { error } = await ctx.supabase.rpc("corregir_proveedor", { p_pedido: id, p_proveedor: proveedorId, p_motivo: motivo.slice(0, 300) });
  if (error) return { ok: false, error: /^(Solo|Escrib|El proveedor|Ese ya|No se puede)/.test(error.message) ? error.message : "No pudimos corregir el proveedor." };
  ["/pedidos", `/pedidos/${id}`, "/pipeline", "/pagos", "/costos", "/control", "/informes", "/"].forEach((r) => revalidatePath(r));
  return { ok: true };
}

export async function saldoPedido(id: string) {
  const ctx = await getContext();
  const [{ data: p }, { data: pagos }] = await Promise.all([
    ctx.supabase.from("pedidos_compra").select("total, envio_proveedor, otros_cargos, impuestos_adicionales, moneda").eq("id", id).maybeSingle(),
    ctx.supabase.from("pagos").select("monto").eq("pedido_id", id).eq("estado", "pagado"),
  ]);
  if (!p || !pagos) return null;
  let usd: { saldo: number; restoArs: number; cotizacion: number } | null = null;
  if (p.moneda === "USD") {
    const { data: e } = await ctx.supabase.rpc("estado_usd", { p_pedido: id });
    if (!e) return null;
    usd = { saldo: Number(e.saldo_usd), restoArs: Number(e.resto_ars), cotizacion: Number(e.cot_ref) };
  }
  return { usd, total: Number(p.total), envio: Number(p.envio_proveedor), otros: Number(p.otros_cargos), impuestos: Number(p.impuestos_adicionales), pagado: pagos.reduce((s, m) => s + Math.round(Number(m.monto) * 100), 0) / 100 };
}

export async function recibirPedido(id: string, recibido: Record<string, number>, motivoSaldo = "", llegada: string = hoyAR(), motivoFecha = ""): Promise<Resultado> {
  const ctx = await getContext();
  if (!ctx.puedeEscribir) return { ok: false, error: "Tu rol solo permite ver los datos." };
  const p = z.record(z.uuid(), z.number().min(0, "La cantidad recibida no puede ser negativa.")).safeParse(recibido);
  if (!p.success) return { ok: false, error: "Revisá las cantidades recibidas." };
  // Se valida antes de recibir: después el pedido queda cerrado.
  const f = fechaReal.safeParse(llegada);
  if (!f.success) return { ok: false, error: f.error.issues[0].message };
  const { data: previo } = await ctx.supabase.from("pedidos_compra").select("fecha, fecha_despacho, correcciones").eq("id", id).maybeSingle();
  if (!previo) return { ok: false, error: "El pedido no existe." };
  const rara = f.data < previo.fecha || (!!previo.fecha_despacho && f.data < previo.fecha_despacho), nota = motivoFecha.trim().slice(0, 400);
  if (rara && nota.length < 5) return { ok: false, error: SIN_MOTIVO };
  // Con saldo sin pagar solo se recibe dejando el motivo por escrito. Se calcula acá, no se confía en la pantalla.
  const [cuenta, items] = await Promise.all([saldoPedido(id), itemsPedido(id)]);
  if (!cuenta) return { ok: false, error: "No pudimos verificar el saldo del pedido." };
  const ajuste = items.reduce((s, i) => s + Number(i.precio_unitario) * ((p.data[i.id] ?? Number(i.cantidad)) - Number(i.cantidad)), 0);
  // En dólares se compara en dólares: los pesos cambian con la cotización.
  const debe = cuenta.usd
    ? cuenta.usd.restoArs > 0 || cuenta.usd.saldo + items.reduce((s, i) => s + Number(i.precio_usd) * ((p.data[i.id] ?? Number(i.cantidad)) - Number(i.cantidad)), 0) >= 0.01
    : Math.round((cuenta.total + ajuste - cuenta.pagado) * 100) > 0;
  if (debe) {
    const motivo = motivoSaldo.trim();
    if (!motivo) return { ok: false, error: "Queda saldo sin pagar: escribí el motivo para recibirlo igual." };
    const { error: e } = await ctx.supabase.from("pedidos_compra").update({ motivo_saldo: motivo.slice(0, 300) }).eq("id", id);
    if (e) return { ok: false, error: "No pudimos guardar el motivo, así que no se recibió." };
  }
  const { error } = await ctx.supabase.rpc("recibir_pedido", { p_pedido: id, p_recibido: p.data });
  if (error) return { ok: false, error: error.message.length < 160 ? error.message : "No pudimos recibir el pedido." };
  // La base anota hoy; si llegó otro día, manda lo que se cargó.
  const { error: errorFecha } = await ctx.supabase.from("pedidos_compra").update({ fecha_recepcion: f.data, ...(rara ? { correccion: nota, correcciones: previo.correcciones + 1 } : {}) }).eq("id", id);
  if (errorFecha) return { ok: false, error: "El pedido quedó recibido, pero con la fecha de hoy: corregila desde «Ver»." };
  revalidatePath("/pedidos"); revalidatePath("/pipeline"); revalidatePath(`/pedidos/${id}`); revalidatePath("/stock"); revalidatePath("/pagos"); revalidatePath("/costos");
  return { ok: true };
}

export type OrdenImprimible = {
  numero: number; fecha: string; observaciones: string | null;
  empresa: { nombre: string; cuit: string | null; domicilio: string | null; telefono: string | null };
  proveedor: { nombre: string; cuit: string | null; direccion: string | null; telefono: string | null; email: string | null };
  items: { codigo: string; descripcion: string; color: string; cantidad: number; precio: number; subtotal: number }[];
  /** En "USD", precios, subtotal e IVA van en dólares; envío, otros e impuestos en pesos. `total` es solo mercadería + IVA. */
  moneda: "ARS" | "USD"; dolar: ReglaDolar;
  subtotal: number; iva: number; envio: number; otros: number; impuestos: number; total: number;
};

/** Lo que se le manda al proveedor: siempre lo PEDIDO, también si después llegó otra cantidad. */
export async function datosOrden(id: string): Promise<OrdenImprimible | null> {
  const ctx = await getContext();
  const [{ data: p }, { data: items }, { data: org }] = await Promise.all([
    ctx.supabase.from("pedidos_compra").select("*, proveedores(nombre, cuit, direccion, telefono, email, dolar_tipo, dolar_acordado)").eq("id", id).maybeSingle(),
    ctx.supabase.from("pedido_items").select("*").eq("pedido_id", id).order("id"),
    ctx.supabase.from("organizations").select("nombre, razon_social, cuit, domicilio, telefono").eq("id", ctx.orgId).maybeSingle(),
  ]);
  if (!p || !p.proveedores) return null;
  const usd = p.moneda === "USD";
  const unitario = (i: { precio_unitario: number; precio_usd: number | null }) => Number(usd ? i.precio_usd : i.precio_unitario);
  const bruto = (i: Parameters<typeof unitario>[0] & { cantidad: number }) => Math.round(unitario(i) * Number(i.cantidad) * 100) / 100;
  const subtotal = (items ?? []).reduce((s, i) => s + Math.round(bruto(i) * 100), 0) / 100;
  // Igual que en pantalla: precios sin IVA y el IVA sumado aparte. Sin crédito fiscal el precio ya es el final.
  const discrimina = !CONDICIONES_SIN_DISCRIMINAR.includes(p.condicion_iva ?? "");
  const lineas = (items ?? []).map((i) => {
    const cantidad = Number(i.cantidad), precio = discrimina ? sinIva(unitario(i), Number(i.iva_alicuota)) : unitario(i);
    return { codigo: i.codigo_proveedor ?? "", descripcion: i.descripcion, color: i.color ?? "", cantidad, precio, subtotal: discrimina ? Math.round(precio * cantidad * 100) / 100 : bruto(i) };
  });
  const neto = lineas.reduce((s, i) => s + Math.round(i.subtotal * 100), 0) / 100;
  const envio = Number(p.envio_proveedor), otros = Number(p.otros_cargos), impuestos = Number(p.impuestos_adicionales);
  return {
    numero: p.numero, fecha: p.fecha, observaciones: p.observaciones,
    empresa: { nombre: org?.razon_social || org?.nombre || ctx.orgNombre, cuit: org?.cuit ?? null, domicilio: org?.domicilio ?? null, telefono: org?.telefono ?? null },
    proveedor: p.proveedores, dolar: reglaDolar(p.proveedores),
    items: lineas,
    subtotal: neto, iva: Math.round((subtotal - neto) * 100) / 100, envio, otros, impuestos, moneda: usd ? "USD" : "ARS", total: Math.round((usd ? subtotal : subtotal + envio + otros + impuestos) * 100) / 100,
  };
}
