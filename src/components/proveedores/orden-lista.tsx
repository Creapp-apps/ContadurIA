"use client";
import { ArrowDown, ArrowUp, ArrowUpDown, Search } from "lucide-react";
import { cn } from "@/lib/utils";

export type Orden = { campo: "codigo" | "producto" | "precio"; asc: boolean } | null;
type Valores = { codigo: string | null; producto: string; precio: number };

const texto = new Intl.Collator("es", { numeric: true, sensitivity: "base" });
/** Sin acentos ni mayúsculas, para que «matelase» encuentre «MATELASÉ». */
const llano = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export const coincide = (f: Valores, q: string) => llano(`${f.codigo ?? ""} ${f.producto}`).includes(llano(q.trim()));

/** El primer toque ordena de menor a mayor; el siguiente lo invierte. */
export const siguiente = (actual: Orden, campo: NonNullable<Orden>["campo"]): NonNullable<Orden> => ({ campo, asc: actual?.campo === campo ? !actual.asc : true });

/** Lo que no tiene código o precio queda al final en los dos sentidos. */
export function ordenar<T>(filas: T[], orden: Orden, valores: (f: T) => Valores): T[] {
  if (!orden) return filas;
  const { campo, asc } = orden;
  return [...filas].sort((a, b) => {
    const x = valores(a)[campo], y = valores(b)[campo];
    const faltaX = x === null || x === "" || Number.isNaN(x), faltaY = y === null || y === "" || Number.isNaN(y);
    if (faltaX || faltaY) return Number(faltaX) - Number(faltaY);
    const d = typeof x === "number" ? x - (y as number) : texto.compare(x as string, y as string);
    return asc ? d : -d;
  });
}

export function Encabezado({ campo, etiqueta, orden, onOrdenar, className, derecha }: { campo: NonNullable<Orden>["campo"]; etiqueta: string; orden: Orden; onOrdenar: (o: NonNullable<Orden>) => void; className?: string; derecha?: boolean }) {
  const activo = orden?.campo === campo;
  const Icono = !activo ? ArrowUpDown : orden.asc ? ArrowUp : ArrowDown;
  return (
    <th className={cn("py-2 font-normal", className)} aria-sort={activo ? (orden.asc ? "ascending" : "descending") : undefined}>
      <button type="button" onClick={() => onOrdenar(siguiente(orden, campo))} title={`Ordenar por ${etiqueta.toLowerCase()}`} className={cn("inline-flex items-center gap-1 rounded hover:text-ink", activo && "font-medium text-ink", derecha && "flex-row-reverse")}>
        {etiqueta}<Icono className={cn("size-3", !activo && "opacity-50")} />
      </button>
    </th>
  );
}

export function Buscador({ valor, onChange, className }: { valor: string; onChange: (v: string) => void; className?: string }) {
  return (
    <div className={cn("relative w-56", className)}>
      <Search className="absolute left-3 top-2.5 size-4 text-ink-40" />
      <input type="search" value={valor} onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => e.key === "Enter" && e.preventDefault()} placeholder="Buscar producto" aria-label="Buscar producto" className="h-9 w-full rounded-lg bg-wash pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-ink/20" />
    </div>
  );
}
