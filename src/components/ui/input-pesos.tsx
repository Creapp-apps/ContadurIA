"use client";
import { inputCls } from "./input-cls";
import { cn } from "@/lib/utils";

/** "375490,5" → "375.490,5". Los puntos son siempre separadores de miles; la coma, los centavos. */
export function formatearPesos(v: string): string {
  const [entero = "", ...resto] = v.replace(/[^\d,]/g, "").split(",");
  const miles = entero.replace(/^0+(?=\d)/, "").slice(0, 12).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return resto.length ? `${miles || "0"},${resto.join("").slice(0, 2)}` : miles;
}
export const pesosANumero = (v: string) => Number(v.replace(/\./g, "").replace(",", ".")) || 0;
export const numeroAPesos = (n: number) => (n > 0 ? formatearPesos(String(n).replace(".", ",")) : "");

type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type" | "inputMode"> & { value: string; onChange: (v: string) => void };

/** Campo de plata: "$" fijo adelante y separador de miles mientras se escribe. */
export function InputPesos({ value, onChange, className, ...rest }: Props) {
  const cambiar = (e: React.ChangeEvent<HTMLInputElement>) => {
    const el = e.currentTarget, ev = e.nativeEvent as InputEvent;
    let crudo = el.value, cursor = el.selectionStart ?? crudo.length;
    // El punto tecleado vale como coma, y al pegar "1234.56" es decimal (no miles).
    if (ev.data === "." && !crudo.includes(",")) crudo = crudo.slice(0, cursor - 1) + "," + crudo.slice(cursor);
    else if (ev.inputType === "insertFromPaste" && /^\s*\$?\s*\d+\.\d{1,2}\s*$/.test(crudo)) crudo = crudo.replace(".", ",");
    const nuevo = formatearPesos(crudo);
    // El cursor queda detrás de la misma cifra aunque aparezcan o desaparezcan puntos.
    let cifras = crudo.slice(0, cursor).replace(/[^\d,]/g, "").length;
    for (cursor = 0; cursor < nuevo.length && cifras > 0; cursor++) if (nuevo[cursor] !== ".") cifras--;
    el.value = nuevo;
    el.setSelectionRange(cursor, cursor);
    onChange(nuevo);
  };
  return (
    <span className="relative block min-w-0 flex-1">
      <span aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-semibold text-ink-60">$</span>
      <input {...rest} type="text" inputMode="decimal" autoComplete="off" value={value} onChange={cambiar} placeholder={rest.placeholder ?? "0"}
        className={cn(inputCls, "w-full pl-7 text-right font-semibold tabular-nums", className)} />
    </span>
  );
}
