"use client";
import { useActionState } from "react";
import { crearEmpresa } from "./actions";

export function EmpresaForm() {
  const [state, action, pending] = useActionState(crearEmpresa, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <label className="text-xs text-ink-60" htmlFor="nombre">Nombre de la empresa</label>
      <input id="nombre" name="nombre" required placeholder="Made in Mate"
        className="h-10 rounded-lg border border-line px-3 outline-none focus:ring-2 focus:ring-ink/20" />
      {state?.error && <p role="alert" className="text-xs text-[#c0392b]">{state.error}</p>}
      <button disabled={pending} className="mt-2 h-10 rounded-lg bg-ink font-medium text-white disabled:opacity-60">
        {pending ? "Creando…" : "Crear empresa"}
      </button>
    </form>
  );
}
