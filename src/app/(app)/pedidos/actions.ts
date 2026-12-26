"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getContext } from "@/lib/auth";
import { CONDICIONES_SIN_DISCRIMINAR } from "@/lib/campos";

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
  const { data: nuevo, error } = await ctx.supabase.rpc("guardar_pedido", {
    p_id: (id ?? null) as unknown as string, // null = pedido nuevo
    p_data: { ...data, org_id: ctx.orgId, fecha: data.fecha || null },
  });
  if (error) return { ok: false, error: error.message.length < 140 ? error.message : "No pudimos guardar el pedido." };
  revalidatePath("/pedidos");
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
  revalidatePath("/pedidos"); revalidatePath(`/pedidos/${id}`); revalidatePath("/pagos");
  return { ok: true };
}

export async function recibirPedido(id: string): Promise<Resultado> {
  const ctx = await getContext();
  const { error } = await ctx.supabase.rpc("recibir_pedido", { p_pedido: id });
  if (error) return { ok: false, error: error.message.length < 160 ? error.message : "No pudimos recibir el pedido." };
  revalidatePath("/pedidos"); revalidatePath(`/pedidos/${id}`); revalidatePath("/stock");
  return { ok: true };
}
