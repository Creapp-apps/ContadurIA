"use client";
import { motion } from "motion/react";
import { Plus, UserMinus } from "lucide-react";
import { useState, useTransition } from "react";
import { agregarMiembro, alternarCampo, crearCampo, quitarMiembro } from "@/app/(app)/configuracion/actions";
import { SelectField, Field } from "@/components/ui/fields";
import { Badge, PageHeader, btnPrimary, type Tono } from "@/components/ui/page";
import type { Database } from "@/types/database";

type Miembro = { user_id: string; email: string; nombre: string | null; rol: string };
type Campo = Database["public"]["Tables"]["campos_personalizados"]["Row"];
const ROLES = [["admin", "Administrador"], ["operator", "Operador"], ["viewer", "Solo lectura"]] as const;
const ROL_LABEL: Record<string, [string, Tono]> = { owner: ["Dueño", "violet"], admin: ["Administrador", "blue"], operator: ["Operador", "green"], viewer: ["Solo lectura", "gray"] };
const TIPOS = [["texto", "Texto"], ["entero", "Número entero"], ["decimal", "Número decimal"], ["fecha", "Fecha"], ["booleano", "Sí / No"]] as const;
const ENTIDADES = [["proveedor", "Proveedores"], ["producto", "Productos"]] as const;

export function ConfigView({ empresa, rol, yo, miembros, campos }: { empresa: string; rol: string; yo: string; miembros: Miembro[]; campos: Campo[] }) {
  const esAdmin = rol === "owner" || rol === "admin";
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, msg?: string, reset?: () => void) => {
    setErr(null); setOkMsg(null);
    start(async () => { const r = await fn(); if (!r.ok) setErr(r.error ?? "No se pudo completar."); else { if (msg) setOkMsg(msg); reset?.(); } });
  };
  const card = "rounded-card bg-wash p-5";

  return (
    <>
      <PageHeader title="Configuración" subtitle={empresa} />
      {(err || okMsg) && <p role={err ? "alert" : "status"} className={`rounded-lg px-4 py-2 text-sm ${err ? "bg-snow-red" : "bg-snow-green"}`}>{err ?? okMsg}</p>}
      <div className="grid grid-cols-2 items-start gap-4">
        <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className={card}>
          <h2 className="mb-3 font-semibold">Equipo</h2>
          <ul className="space-y-1">
            {miembros.map((m) => (
              <li key={m.user_id} className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-black/[.03]">
                <span className="grid size-8 flex-none place-items-center rounded-full bg-snow-violet text-xs font-semibold">{(m.nombre ?? m.email)[0].toUpperCase()}</span>
                <span className="min-w-0 flex-1"><b className="block truncate font-medium">{m.nombre ?? m.email}{m.user_id === yo && <span className="font-normal text-ink-40"> (vos)</span>}</b><span className="block truncate text-xs text-ink-40">{m.email}</span></span>
                <Badge tone={ROL_LABEL[m.rol]?.[1]}>{ROL_LABEL[m.rol]?.[0] ?? m.rol}</Badge>
                {esAdmin && m.rol !== "owner" && m.user_id !== yo && <button aria-label={`Quitar a ${m.nombre ?? m.email}`} disabled={pending} onClick={() => confirm("¿Quitar a esta persona de la empresa?") && run(() => quitarMiembro(m.user_id), "Miembro quitado.")} className="grid size-8 place-items-center rounded-lg text-ink-40 hover:bg-black/5"><UserMinus className="size-4" /></button>}
              </li>
            ))}
          </ul>
          {esAdmin ? (
            <form className="mt-4 grid grid-cols-[1fr_150px_auto] items-end gap-2 border-t border-line pt-4" onSubmit={(e) => { e.preventDefault(); const form = e.currentTarget; const f = new FormData(form); run(() => agregarMiembro(String(f.get("email")), String(f.get("rol"))), "Miembro agregado.", () => form.reset()); }}>
              <Field name="email" type="email" label="Agregar por email" placeholder="persona@empresa.com" required />
              <SelectField name="rol" label="Rol" options={ROLES} placeholder={null} defaultValue="operator" />
              <button disabled={pending} className={btnPrimary}>Agregar</button>
              <p className="col-span-3 text-xs text-ink-40">La persona tiene que haberse registrado antes en Contaduría.</p>
            </form>
          ) : <p className="mt-3 text-xs text-ink-40">Solo los administradores pueden gestionar el equipo.</p>}
        </motion.section>

        <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 }} className={card}>
          <h2 className="mb-1 font-semibold">Campos personalizados</h2>
          <p className="mb-3 text-ink-40">Datos propios de tu negocio que aparecen en el formulario de proveedores.</p>
          {campos.length === 0 && <p className="text-ink-40">Todavía no creaste campos.</p>}
          <ul className="space-y-1">
            {campos.map((c) => (
              <li key={c.id} className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-black/[.03]">
                <span className="min-w-0 flex-1"><b className={`block truncate font-medium ${c.activo ? "" : "text-ink-40 line-through"}`}>{c.etiqueta}</b><span className="text-xs text-ink-40">{ENTIDADES.find(([k]) => k === c.entidad)?.[1]} · {TIPOS.find(([k]) => k === c.tipo_dato)?.[1]}{c.obligatorio ? " · obligatorio" : ""}</span></span>
                {esAdmin && <label className="flex items-center gap-1.5 text-xs text-ink-60"><input type="checkbox" checked={c.activo} disabled={pending} onChange={(e) => run(() => alternarCampo(c.id, e.target.checked))} /> Activo</label>}
              </li>
            ))}
          </ul>
          {esAdmin && (
            <form className="mt-4 grid grid-cols-2 items-end gap-2 border-t border-line pt-4" onSubmit={(e) => { e.preventDefault(); const form = e.currentTarget; const f = new FormData(form); run(() => crearCampo({ etiqueta: String(f.get("etiqueta")), entidad: String(f.get("entidad")), tipo_dato: String(f.get("tipo_dato")), obligatorio: f.get("obligatorio") === "on" }), "Campo creado.", () => form.reset()); }}>
              <Field name="etiqueta" label="Nombre del campo" placeholder="Ej: Número de cliente" required className="col-span-2" />
              <SelectField name="entidad" label="Se usa en" options={ENTIDADES} placeholder={null} defaultValue="proveedor" />
              <SelectField name="tipo_dato" label="Tipo de dato" options={TIPOS} placeholder={null} defaultValue="texto" />
              <label className="flex items-center gap-2 text-ink-60"><input type="checkbox" name="obligatorio" /> Obligatorio</label>
              <button disabled={pending} className={btnPrimary}><Plus className="size-4" /> Crear campo</button>
            </form>
          )}
        </motion.section>
      </div>
    </>
  );
}
