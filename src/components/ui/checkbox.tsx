import { cn } from "@/lib/utils";

type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, "type" | "onChange" | "className"> & {
  onChange?: (checked: boolean) => void;
  label?: React.ReactNode;
  className?: string;
};

/** Casilla propia: el <input> real queda oculto (formularios, teclado y lectores siguen funcionando) y el dibujo reacciona a su estado. */
export function Checkbox({ onChange, label, className, disabled, ...rest }: Props) {
  return (
    <label className={cn("group relative inline-flex select-none items-start gap-2", disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer", className)}>
      <input type="checkbox" disabled={disabled} onChange={(e) => onChange?.(e.target.checked)} className="peer sr-only" {...rest} />
      <span aria-hidden className={cn(
        "relative mt-px grid size-[18px] flex-none place-items-center rounded-[6px] border border-ink-40/70 bg-white text-white transition-[background-color,border-color,box-shadow,transform] duration-200",
        "group-hover:border-[#c2410c] group-hover:shadow-[0_0_0_3px_rgba(194,65,12,.10)] group-active:scale-90",
        "peer-checked:border-[#c2410c] peer-checked:bg-[#c2410c] peer-checked:[animation:caja-pop_.38s_cubic-bezier(.34,1.56,.64,1)]",
        "peer-focus-visible:ring-2 peer-focus-visible:ring-[#c2410c]/40 peer-focus-visible:ring-offset-1",
        "[&_path]:[stroke-dasharray:1] [&_path]:[stroke-dashoffset:1] [&_path]:transition-[stroke-dashoffset] [&_path]:duration-300 peer-checked:[&_path]:[stroke-dashoffset:0]")}>
        <svg viewBox="0 0 16 16" className="size-3" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M3.5 8.5l3 3 6-7" pathLength="1" /></svg>
      </span>
      {label !== undefined && <span className="min-w-0">{label}</span>}
    </label>
  );
}
