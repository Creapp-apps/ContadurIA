"use client";
import { motion } from "motion/react";
import { Check } from "lucide-react";
import { anchoStore, animStore, modoStore, type Animacion, type Modo } from "@/components/shell/nav-store";
import { cn } from "@/lib/utils";

function Opcion({ activo, onClick, titulo, detalle, children }: { activo: boolean; onClick: () => void; titulo: string; detalle: string; children?: React.ReactNode }) {
  return (
    <motion.button type="button" onClick={onClick} aria-pressed={activo} whileHover={{ y: -2 }} whileTap={{ scale: 0.98 }}
      className={cn("relative flex flex-col gap-3 rounded-2xl bg-white p-4 text-left outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-ink/30", activo ? "shadow-[0_0_0_2px_#1c1917]" : "shadow-[0_0_0_1px_rgba(0,0,0,.07)] hover:shadow-[0_0_0_1px_rgba(0,0,0,.2)]")}>
      {children}
      <span><b className="block font-medium">{titulo}</b><span className="text-xs text-ink-40">{detalle}</span></span>
      {activo && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="absolute right-3 top-3 grid size-5 place-items-center rounded-full bg-ink text-white"><Check className="size-3" strokeWidth={3} /></motion.span>}
    </motion.button>
  );
}

// Dibujos chiquitos de cómo queda el menú.
const Maqueta = ({ modo }: { modo: Modo }) => (
  <span aria-hidden className="relative block h-20 overflow-hidden rounded-lg bg-wash">
    {modo === "lateral"
      ? <span className="absolute inset-y-2 left-2 w-7 rounded-md bg-ink/80" />
      : <span className="absolute bottom-2 left-1/2 h-4 w-20 -translate-x-1/2 rounded-full bg-ink/80" />}
    <span className={cn("absolute rounded-md bg-black/[.07]", modo === "lateral" ? "inset-y-2 left-12 right-2" : "inset-x-2 bottom-9 top-2")} />
  </span>
);

export function AparienciaSection() {
  const modo = modoStore.useValor();
  const ancho = anchoStore.useValor();
  const anim = animStore.useValor();
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
      <p className="rounded-lg bg-snow-blue px-4 py-2 text-sm">Estas preferencias se guardan en este navegador: cada persona del equipo elige las suyas.</p>

      <section className="rounded-card bg-wash p-5">
        <h2 className="mb-1 font-semibold">Posición del menú</h2>
        <p className="mb-3 text-ink-40">Podés cambiarlo cuando quieras con <kbd className="rounded bg-white px-1.5 py-0.5 text-xs">Ctrl/⌘ J</kbd>.</p>
        <div className="grid grid-cols-2 gap-3">
          <Opcion activo={modo === "lateral"} onClick={() => modoStore.set("lateral")} titulo="Barra lateral" detalle="Flotante a la izquierda, con nombres."><Maqueta modo="lateral" /></Opcion>
          <Opcion activo={modo === "inferior"} onClick={() => modoStore.set("inferior")} titulo="Barra inferior" detalle="Dock abajo, con efecto de lupa."><Maqueta modo="inferior" /></Opcion>
        </div>
        {modo === "lateral" && (
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Opcion activo={ancho === "expandido"} onClick={() => anchoStore.set("expandido")} titulo="Expandida" detalle="Íconos y nombres." />
            <Opcion activo={ancho === "colapsado"} onClick={() => anchoStore.set("colapsado")} titulo="Compacta" detalle="Solo íconos. Atajo: Ctrl/⌘ B." />
          </div>
        )}
      </section>

      <section className="rounded-card bg-wash p-5">
        <h2 className="mb-1 font-semibold">Transición entre secciones</h2>
        <p className="mb-3 text-ink-40">Es la animación que aparece al pasar de una pantalla a otra.</p>
        <div className="grid grid-cols-3 gap-3">
          {([["completa", "Completa", "Unos 2,4 segundos. Ideal para mostrar el sistema."], ["agil", "Ágil", "Poco más de 1 segundo, para el día a día."], ["sin", "Sin transición", "Cambia al instante."]] as [Animacion, string, string][]).map(([k, t, d]) => (
            <Opcion key={k} activo={anim === k} onClick={() => animStore.set(k)} titulo={t} detalle={d} />
          ))}
        </div>
      </section>
    </motion.div>
  );
}
