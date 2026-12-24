import { getContext } from "@/lib/auth";

export async function cargarEditor() {
  const ctx = await getContext();
  const [{ data: proveedores }, { data: productos }] = await Promise.all([
    ctx.supabase.from("proveedores").select("id, nombre, condicion_iva, plazo_pago_dias, estado").order("nombre"),
    ctx.supabase.from("productos").select("id, sku, nombre, color, costo_actual").eq("activo", true).order("nombre"),
  ]);
  return {
    puedeEscribir: ctx.puedeEscribir,
    proveedores: (proveedores ?? []).filter((p) => p.estado === "activo"),
    productos: (productos ?? []).map((p) => ({ ...p, costo_actual: Number(p.costo_actual) })),
  };
}
