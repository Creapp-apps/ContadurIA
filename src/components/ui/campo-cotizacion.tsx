"use client";
import { useState } from "react";
import { InputPesos, numeroAPesos, pesosANumero } from "@/components/ui/input-pesos";
import { formatPesos } from "@/lib/pesos";
import { useCotizacionDe } from "@/lib/use-dolar";
import { nombreDolar, reglaDolar, type ReglaDolar } from "@/lib/regla-dolar";

/** `texto` null = no lo tocaron: se usa la cotización de hoy según la regla del proveedor. */
export function useCotizacion(regla: ReglaDolar = reglaDolar()) {
  const hoy = useCotizacionDe()(regla);
  const [texto, setTexto] = useState<string | null>(null);
  const valor = texto === null ? hoy : pesosANumero(texto) > 0 ? pesosANumero(texto) : null;
  return { valor, texto: texto ?? (hoy ? numeroAPesos(hoy) : ""), setTexto, hoy, regla };
}

export function CampoCotizacion({ c }: { c: ReturnType<typeof useCotizacion> }) {
  return (
    <label className="flex items-center justify-between gap-3 text-sm">
      <span>Dólar del pago<span className="block text-xs text-ink-40">{c.hoy ? `${c.regla.tipo === "acordado" ? "Acordado con el proveedor" : `Hoy, ${nombreDolar(c.regla)}`}: ${formatPesos(c.hoy)}` : "Cargalo a mano"}</span></span>
      <InputPesos value={c.texto} onChange={c.setTexto} className="h-8 w-32" />
    </label>
  );
}
