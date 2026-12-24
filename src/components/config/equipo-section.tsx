"use client";
import { confirmar } from "@/lib/confirmar";
import { AnimatePresence, motion } from "motion/react";
import { UserMinus } from "lucide-react";
import { agregarMiembro, quitarMiembro } from "@/app/(app)/configuracion/actions";
import { Field, SelectField } from "@/components/ui/fields";
import { Badge, btnPrimary, type Tono } from "@/components/ui/page";
import { useAccion } from "./use-accion";

export type Miembro = { user_id: string; email: string; nombre: string | null; rol: string };
const ROLES = [["admin", "Administrador"], ["operator", "Operador"], ["viewer", "Solo lectura"]] as const;
const ROL_LABEL: Record<string, [string, Tono]> = { owner: ["Dueño", "violet"], admin: ["Administrador", "blue"], operator: ["Operador", "green"], viewer: ["Solo lectura", "gray"] };

export function EquipoSection({ rol, yo, miembros }: { rol: string; yo: string; miembros: Miembro[] }) {
  const esAdmin = rol === "owner" || rol === "admin";
  const { pending, run, aviso } = useAccion();
  return (
    <>
      {aviso}
      <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="rounded-card bg-wash p-5">
        <h2 className="mb-1 font-semibold">Equipo</h2>
        <p className="mb-3 text-ink-40">Quién puede entrar a la empresa y qué puede hacer: el administrador cambia la configuración, el operador carga datos y el de solo lectura únicamente mira.</p>
        <ul className="space-y-1">
          <AnimatePresence initial={false}>
          {miembros.map((m) => (
            <motion.li key={m.user_id} layout="position" className="flex items-center gap-3 overflow-hidden rounded-lg px-2 py-2 hover:bg-black/[.03]"
              initial={{ opacity: 0, x: -40, height: 0, scale: 0.95 }} animate={{ opacity: 1, x: 0, height: "auto", scale: 1, transition: { x: { type: "spring", stiffness: 420, damping: 20 }, scale: { type: "spring", stiffness: 420, damping: 20 }, height: { duration: 0.3 } } }}
              exit={{ opacity: 0, x: 110, height: 0, scale: 0.94, transition: { duration: 0.3, ease: [0.4, 0, 0.9, 0.5], height: { delay: 0.14, duration: 0.24 } } }}>
              <span className="grid size-8 flex-none place-items-center rounded-full bg-snow-violet text-xs font-semibold">{(m.nombre ?? m.email)[0].toUpperCase()}</span>
              <span className="min-w-0 flex-1"><b className="block truncate font-medium">{m.nombre ?? m.email}{m.user_id === yo && <span className="font-normal text-ink-40"> (vos)</span>}</b><span className="block truncate text-xs text-ink-40">{m.email}</span></span>
              <Badge tone={ROL_LABEL[m.rol]?.[1]}>{ROL_LABEL[m.rol]?.[0] ?? m.rol}</Badge>
              {esAdmin && m.rol !== "owner" && m.user_id !== yo && <button aria-label={`Quitar a ${m.nombre ?? m.email}`} disabled={pending} onClick={async () => { if (await confirmar({ titulo: `¿Quitar a ${m.nombre ?? m.email}?`, mensaje: "Pierde el acceso a la empresa de inmediato. Podés volver a agregarla cuando quieras.", confirmar: "Quitar", peligro: true })) run(() => quitarMiembro(m.user_id), "Miembro quitado."); }} className="grid size-8 place-items-center rounded-lg text-ink-40 hover:bg-black/5"><UserMinus className="size-4" /></button>}
            </motion.li>
          ))}
          </AnimatePresence>
        </ul>
        {esAdmin ? (
          <form className="mt-4 grid grid-cols-[1fr_150px_auto] items-end gap-2 border-t border-line pt-4" onSubmit={(e) => { e.preventDefault(); const form = e.currentTarget; const f = new FormData(form); run(() => agregarMiembro(String(f.get("email")), String(f.get("rol"))), "Miembro agregado.", () => form.reset()); }}>
            <Field name="email" mascara="email" label="Agregar por email" placeholder="persona@empresa.com" required />
            <SelectField name="rol" label="Rol" options={ROLES} placeholder={null} defaultValue="operator" />
            <button disabled={pending} className={btnPrimary}>Agregar</button>
            <p className="col-span-3 text-xs text-ink-40">La persona tiene que haberse registrado antes en ContadurIA.</p>
          </form>
        ) : <p className="mt-3 text-xs text-ink-40">Solo los administradores pueden gestionar el equipo.</p>}
      </motion.section>
    </>
  );
}
