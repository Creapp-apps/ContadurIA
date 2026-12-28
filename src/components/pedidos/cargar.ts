import { getContext } from "@/lib/auth";
import { reglaIva } from "@/lib/iva";

export async function cargarEditor() {
  const ctx = await getContext();
  const [{ data: proveedores }, { data: productos }] = await Promise.all([
    ctx.supabase.from("proveedores").select("id, nombre, condicion_iva, campos_extra, plazo_pago_dias, estado, cotiza_usd").order("nombre"),
    ctx.supabase.from("productos").select("id, sku, nombre, color, costo_actual").eq("activo", true).order("nombre"),
  ]);
  return {
    puedeEscribir: ctx.puedeEscribir,
    proveedores: (proveedores ?? []).filter((p) => p.estado === "activo").map(({ campos_extra, ...p }) => ({ ...p, regla: reglaIva({ condicion_iva: p.condicion_iva, campos_extra }) })),
    productos: (productos ?? []).map((p) => ({ ...p, costo_actual: Number(p.costo_actual) })),
  };
}
