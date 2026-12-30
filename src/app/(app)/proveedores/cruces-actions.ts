"use server";
import { getContext } from "@/lib/auth";
import { todo } from "@/lib/capas";
import { cruces, type Cruce } from "@/lib/alta-desde-factura";

/** ¿Algún dato de lo que se está cargando ya figura en otro proveedor? */
export async function buscarCruces(valores: Record<string, string>): Promise<Cruce[]> {
  const { supabase } = await getContext();
  const proveedores = await todo((d) => supabase.from("proveedores").select("id, nombre, cuit, telefono, email, pagina_web, direccion").order("id").range(d, d + 999));
  return cruces(valores, proveedores);
}
