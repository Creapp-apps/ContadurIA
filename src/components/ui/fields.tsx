import { cn } from "@/lib/utils";
import { DatePicker } from "./date-picker";
import { Select } from "./select";

export const inputCls = "h-10 w-full rounded-lg border border-line bg-white px-3 outline-none transition-shadow placeholder:text-ink-40 focus:ring-2 focus:ring-ink/20";

type Common = { label: string; error?: string; hint?: string };

export function Field({ label, error, hint, id, className, ...rest }: Common & React.InputHTMLAttributes<HTMLInputElement>) {
  const key = id ?? rest.name;
  return (
    <div className={className}>
      <label htmlFor={key} className="mb-1 block text-xs text-ink-60">{label}</label>
      {rest.type === "date"
        ? <DatePicker id={key} name={rest.name} required={rest.required} disabled={rest.disabled} defaultValue={rest.defaultValue as string | undefined} className={error ? "border-[#c0392b]" : undefined} />
        : <input id={key} aria-invalid={!!error} className={cn(inputCls, error && "border-[#c0392b]")} {...rest} />}
      {error ? <p className="mt-1 text-xs text-[#c0392b]">{error}</p> : hint ? <p className="mt-1 text-xs text-ink-40">{hint}</p> : null}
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
