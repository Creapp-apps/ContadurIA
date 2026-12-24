import { Suspense } from "react";
import { CamposProveedorSection } from "@/components/config/campos-proveedor";
import { Cargando } from "@/components/shell/cargando";
import { getContext } from "@/lib/auth";
import { opcionesDe } from "@/lib/campos";

async function Datos() {
  const { supabase, rol } = await getContext();
  const [{ data: campos }, { data: fijos }] = await Promise.all([
    supabase.from("campos_personalizados").select("*").eq("entidad", "proveedor").order("orden"),
    supabase.from("campos_fijos_config").select("clave, etiqueta, oculto").eq("entidad", "proveedor"),
  ]);
  return <CamposProveedorSection esAdmin={rol === "owner" || rol === "admin"} fijos={fijos ?? []}
    campos={(campos ?? []).map((c) => ({ id: c.id, clave: c.clave, etiqueta: c.etiqueta, tipo_dato: c.tipo_dato, obligatorio: c.obligatorio, grupo: c.grupo, opciones: opcionesDe(c.opciones), activo: c.activo }))} />;
}
export default function Page() {
  return <Suspense fallback={<Cargando ruta="/configuracion" />}><Datos /></Suspense>;
}
