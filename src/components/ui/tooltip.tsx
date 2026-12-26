import { cn } from "@/lib/utils";

/** Tooltip inmediato (sin demora) al pasar el mouse o enfocar con teclado. El hijo debe ser un solo elemento. */
export function Tooltip({ texto, children, className }: { texto: string; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("group/tip relative inline-flex", className)}>
      {children}
      <span role="tooltip" className="pointer-events-none absolute bottom-full left-1/2 z-40 mb-2 -translate-x-1/2 translate-y-1 whitespace-nowrap rounded-lg bg-ink px-2.5 py-1.5 text-xs text-white opacity-0 shadow-lg transition-[opacity,transform] duration-100 group-hover/tip:translate-y-0 group-hover/tip:opacity-100 group-focus-within/tip:translate-y-0 group-focus-within/tip:opacity-100">{texto}</span>
    </span>
  );
}
