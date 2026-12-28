"use client";
import { useState } from "react";
import { InputPesos, numeroAPesos, pesosANumero } from "@/components/ui/input-pesos";
import { formatPesos } from "@/lib/pesos";
import { useDolar } from "@/lib/use-dolar";

/** `texto` null = no lo tocaron: se usa el blue vendedor de hoy. */
export function useCotizacion() {
  const hoy = useDolar()?.venta ?? null;
  const [texto, setTexto] = useState<string | null>(null);
  const valor = texto === null ? hoy : pesosANumero(texto) > 0 ? pesosANumero(texto) : null;
  return { valor, texto: texto ?? (hoy ? numeroAPesos(hoy) : ""), setTexto, hoy };
}

export function CampoCotizacion({ c }: { c: ReturnType<typeof useCotizacion> }) {
  return (
    <label className="flex items-center justify-between gap-3 text-sm">
      <span>Dólar del pago<span className="block text-xs text-ink-40">{c.hoy ? `Blue vendedor hoy ${formatPesos(c.hoy)}` : "Cargalo a mano"}</span></span>
      <InputPesos value={c.texto} onChange={c.setTexto} className="h-8 w-32" />
    </label>
  );
}
