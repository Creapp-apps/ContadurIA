import { getContext } from "@/lib/auth";
import { todo } from "@/lib/capas";
import type { Vende } from "@/lib/quien-vende";
import { reglaIva } from "@/lib/iva";
import { aLotes } from "@/lib/saldo-favor";

export async function cargarEditor() {
  const ctx = await getContext();
  const [{ data: proveedores }, { data: productos }, listas, comprados, saldos] = await Promise.all([
    ctx.supabase.from("proveedores").select("id, nombre, descuentos, condicion_iva, emite, campos_extra, plazo_pago_dias, estado, cotiza_usd, dolar_tipo, dolar_acordado, compra_minima").order("nombre"),
    ctx.supabase.from("productos").select("id, sku, nombre, color, costo_actual").eq("activo", true).order("nombre"),
    todo((d) => ctx.supabase.from("proveedor_precios").select("proveedor_id, producto").order("id").range(d, d + 999)),
    todo((d) => ctx.supabase.from("pedido_items").select("descripcion, pedidos_compra!inner(id, proveedor_id, fecha, estado)")
      .neq("pedidos_compra.estado", "anulado").order("id").range(d, d + 999)),
    todo((d) => ctx.supabase.from("v_saldos_a_favor").select("*").gt("disponible", 0).order("origen_id").range(d, d + 999)),
  ]);
  const vende: Vende[] = [
    ...listas.map((l) => ({ proveedorId: l.proveedor_id, producto: l.producto, pedido: null, fecha: null })),
    ...comprados.map((i) => ({ proveedorId: i.pedidos_compra.proveedor_id, producto: i.descripcion, pedido: i.pedidos_compra.id, fecha: i.pedidos_compra.fecha })),
  ];
  return {
    puedeEscribir: ctx.puedeEscribir,
    saldos: aLotes(saldos),
    vende,
    esAdmin: ctx.esAdmin,
    proveedores: (proveedores ?? []).filter((p) => p.estado === "activo").map(({ campos_extra, ...p }) => ({ ...p, regla: reglaIva({ condicion_iva: p.condicion_iva, emite: p.emite, campos_extra }) })),
    productos: (productos ?? []).map((p) => ({ ...p, costo_actual: Number(p.costo_actual) })),
  };
}
