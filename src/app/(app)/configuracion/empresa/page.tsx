import { Suspense } from "react";
import { EmpresaSection } from "@/components/config/empresa-section";
import { Cargando } from "@/components/shell/cargando";
import { getContext } from "@/lib/auth";

async function Datos() {
  const { supabase, orgId, rol } = await getContext();
  const { data } = await supabase.from("organizations").select("nombre, prefijo_codigo, razon_social, cuit, condicion_iva, domicilio, telefono").eq("id", orgId).single();
  return <EmpresaSection datos={data ?? { prefijo_codigo: "PR", nombre: "", razon_social: null, cuit: null, condicion_iva: null, domicilio: null, telefono: null }} esAdmin={rol === "owner" || rol === "admin"} />;
}
export default function Page() {
  return <Suspense fallback={<Cargando ruta="/configuracion" />}><Datos /></Suspense>;
}
