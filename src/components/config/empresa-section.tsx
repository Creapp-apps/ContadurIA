"use client";
import { motion } from "motion/react";
import { guardarEmpresa } from "@/app/(app)/configuracion/actions";
import { Field, SelectField } from "@/components/ui/fields";
import { btnPrimary } from "@/components/ui/page";
import { CONDICIONES_IVA } from "@/lib/proveedor-schema";
import { useAccion } from "./use-accion";

export type DatosEmpresa = { prefijo_codigo: string; nombre: string; razon_social: string | null; cuit: string | null; condicion_iva: string | null; domicilio: string | null; telefono: string | null };

export function EmpresaSection({ datos, esAdmin }: { datos: DatosEmpresa; esAdmin: boolean }) {
  const { pending, run, aviso } = useAccion();
  return (
    <>
      {aviso}
      <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="rounded-card bg-wash p-5">
        <h2 className="mb-1 font-semibold">Datos de la empresa</h2>
        <p className="mb-4 text-ink-40">Es la información fiscal y de contacto de tu negocio. El nombre se ve en el menú y en los avisos.</p>
        <form className="grid grid-cols-2 gap-3" onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          run(() => guardarEmpresa(Object.fromEntries(["nombre", "prefijo_codigo", "razon_social", "cuit", "condicion_iva", "domicilio", "telefono"].map((k) => [k, String(f.get(k) ?? "")]))), "Datos guardados.");
        }}>
          <fieldset disabled={!esAdmin} className="contents">
            <Field name="nombre" label="Nombre comercial *" defaultValue={datos.nombre} required />
            <div><Field name="prefijo_codigo" label="Iniciales para códigos de producto *" defaultValue={datos.prefijo_codigo} required maxLength={6} />
              <p className="mt-1 text-xs text-ink-40">Así empiezan los códigos del stock (ej. {datos.prefijo_codigo}-0001). Si las cambiás, se actualizan todos.</p></div>
            <Field name="razon_social" label="Razón social" defaultValue={datos.razon_social ?? ""} />
            <Field name="cuit" label="CUIT" defaultValue={datos.cuit ?? ""} mascara="cuit" />
            <SelectField name="condicion_iva" label="Condición frente al IVA" options={CONDICIONES_IVA} defaultValue={datos.condicion_iva ?? ""} />
            <Field name="telefono" label="Teléfono" defaultValue={datos.telefono ?? ""} mascara="telefono" />
            <Field name="domicilio" label="Domicilio fiscal" defaultValue={datos.domicilio ?? ""} className="col-span-2" />
          </fieldset>
          {esAdmin ? <div className="col-span-2 flex justify-end"><button disabled={pending} className={btnPrimary}>{pending ? "Guardando…" : "Guardar cambios"}</button></div>
            : <p className="col-span-2 text-xs text-ink-40">Solo los administradores pueden cambiar estos datos.</p>}
        </form>
      </motion.section>
    </>
  );
}
