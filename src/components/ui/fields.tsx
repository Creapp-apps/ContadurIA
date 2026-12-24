import { cn } from "@/lib/utils";
import { DatePicker } from "./date-picker";
import { Select } from "./select";

import { inputCls } from "./input-cls";
import { InputValidado } from "./input-mask";
import type { Mascara } from "@/lib/mascaras";

export { inputCls };

type Common = { label: string; error?: string; hint?: string };

export function Field({ label, error, hint, id, className, mascara, ...rest }: Common & { mascara?: Mascara } & React.InputHTMLAttributes<HTMLInputElement>) {
  const key = id ?? rest.name;
  return (
    <div className={className}>
      <label htmlFor={key} className="mb-1 block text-xs text-ink-60">{label}</label>
      {rest.type === "date"
        ? <DatePicker id={key} name={rest.name} required={rest.required} disabled={rest.disabled} defaultValue={rest.defaultValue as string | undefined} className={error ? "border-[#c0392b]" : undefined} />
        : mascara
          ? <InputValidado mascara={mascara} id={key} error={error} {...rest} />
          : <input id={key} aria-invalid={!!error} className={cn(inputCls, error && "border-[#c0392b]")} {...rest} />}
      {!mascara && error ? <p className="mt-1 text-xs text-[#c0392b]">{error}</p> : null}
      {!error && hint ? <p className="mt-1 text-xs text-ink-40">{hint}</p> : null}
    </div>
  );
}

export function SelectField({ label, error, id, options, placeholder = "Sin definir", className, name, value, defaultValue, onChange, required, disabled }:
  Common & { options: readonly (readonly [string, string])[]; placeholder?: string | null; className?: string; name?: string; id?: string; value?: string; defaultValue?: string; onChange?: (v: string) => void; required?: boolean; disabled?: boolean }) {
  const key = id ?? name;
  return (
    <div className={className}>
      <label htmlFor={key} className="mb-1 block text-xs text-ink-60">{label}</label>
      <Select id={key} name={name} options={options} placeholder={placeholder} value={value} defaultValue={defaultValue} onChange={onChange} required={required} disabled={disabled} aria-invalid={!!error} className={error ? "border-[#c0392b]" : undefined} />
      {error && <p className="mt-1 text-xs text-[#c0392b]">{error}</p>}
    </div>
  );
}

export function TextArea({ label, id, ...rest }: { label: string } & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const key = id ?? rest.name;
  return (
    <div>
      <label htmlFor={key} className="mb-1 block text-xs text-ink-60">{label}</label>
      <textarea id={key} rows={3} className={cn(inputCls, "h-auto py-2")} {...rest} />
    </div>
  );
}
