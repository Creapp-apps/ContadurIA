"use client";
import { useState } from "react";
import { aplicarMascara, MASCARAS, type Mascara } from "@/lib/mascaras";
import { cn } from "@/lib/utils";
import { inputCls } from "./input-cls";

type Props = { mascara: Mascara } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "inputMode" | "type">;

/** Input con formato fijo: no deja escribir caracteres inválidos y da formato mientras se tipea. */
export function InputMask({ mascara, onChange, defaultValue, ...rest }: Props) {
  const def = MASCARAS[mascara];
  const inicial = defaultValue == null ? defaultValue : def.limpiar(String(defaultValue));
  return (
    <input {...rest} type="text" inputMode={def.inputMode} autoComplete="off" spellCheck={false} placeholder={rest.placeholder ?? def.placeholder}
      {...(rest.value === undefined ? { defaultValue: inicial } : {})}
      onChange={(e) => { aplicarMascara(e.currentTarget, def); onChange?.(e); }} />
  );
}

/** InputMask con validación en vivo: avisa apenas el valor está completo o al salir del campo. */
export function InputValidado({ mascara, error, className, onChange, onBlur, ...rest }: Props & { error?: string }) {
  const def = MASCARAS[mascara];
  const [local, setLocal] = useState<string | null>(null);
  const mensaje = error ?? local;
  return (
    <>
      <InputMask mascara={mascara} {...rest} aria-invalid={!!mensaje} className={cn(className ?? inputCls, mensaje && "border-[#c0392b]")}
        onChange={(e) => { const v = e.currentTarget.value; setLocal(def.completo?.(v) ? def.validar?.(v) ?? null : null); onChange?.(e); }}
        onBlur={(e) => { setLocal(def.validar?.(e.currentTarget.value) ?? null); onBlur?.(e); }} />
      {mensaje && <p role="alert" className="mt-1 text-xs text-[#c0392b]">{mensaje}</p>}
    </>
  );
}
