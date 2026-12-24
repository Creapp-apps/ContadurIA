"use client";
import { AnimatePresence, motion } from "motion/react";
import { useActionState, useState } from "react";
import { cn } from "@/lib/utils";
import { crearCuenta, ingresar } from "./actions";

const input = "h-10 w-full rounded-lg border border-line bg-white px-3 outline-none transition-shadow placeholder:text-ink-40 focus:ring-2 focus:ring-ink/20";

export function LoginForm({ next }: { next?: string }) {
  const [modo, setModo] = useState<"ingresar" | "crear">("ingresar");
  const [s1, a1, p1] = useActionState(ingresar, undefined);
  const [s2, a2, p2] = useActionState(crearCuenta, undefined);
  const crear = modo === "crear";
  const state = crear ? s2 : s1;
  const pending = crear ? p2 : p1;

  return (
    <div className="w-full max-w-sm">
      <div className="mb-6 flex rounded-lg bg-wash p-1">
        {(["ingresar", "crear"] as const).map((m) => (
          <button key={m} type="button" onClick={() => setModo(m)}
            className={cn("relative h-8 flex-1 rounded-md text-sm font-medium transition-colors", modo === m ? "text-ink" : "text-ink-60")}>
            {modo === m && <motion.span layoutId="tab-login" className="absolute inset-0 rounded-md bg-white shadow-sm" />}
            <span className="relative">{m === "ingresar" ? "Ingresar" : "Crear cuenta"}</span>
          </button>
        ))}
      </div>
      <form action={crear ? a2 : a1} className="flex flex-col gap-3">
        {next && <input type="hidden" name="next" value={next} />}
        <AnimatePresence initial={false}>
          {crear && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
              <label className="mb-1 block text-xs text-ink-60" htmlFor="nombre">Nombre y apellido</label>
              <input id="nombre" name="nombre" autoComplete="name" className={input} placeholder="Seba Maza" />
            </motion.div>
          )}
        </AnimatePresence>
        <div>
          <label className="mb-1 block text-xs text-ink-60" htmlFor="email">Email</label>
          <input id="email" name="email" type="email" required autoComplete="email" className={input} placeholder="vos@empresa.com" />
        </div>
        <div>
          <label className="mb-1 block text-xs text-ink-60" htmlFor="password">Contraseña</label>
          <input id="password" name="password" type="password" required minLength={8} autoComplete={crear ? "new-password" : "current-password"} className={input} placeholder="Mínimo 8 caracteres" />
        </div>
        {state?.error && <p role="alert" className="text-xs text-[#c0392b]">{state.error}</p>}
        <motion.button whileTap={{ scale: 0.98 }} disabled={pending} type="submit"
          className="mt-2 h-10 rounded-lg bg-ink font-medium text-white transition-opacity disabled:opacity-60">
          {pending ? "Un momento…" : crear ? "Crear cuenta" : "Ingresar"}
        </motion.button>
      </form>
    </div>
  );
}
