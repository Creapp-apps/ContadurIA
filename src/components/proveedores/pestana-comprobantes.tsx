"use client";
import { ChevronDown, ReceiptText, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { eliminarComprobante, listarComprobantes, type Comprobante } from "@/app/(app)/proveedores/comprobantes-actions";
import { nombreComprobante } from "@/lib/comprobantes";
import { avisar, confirmar } from "@/lib/confirmar";
import { fechaLarga } from "@/lib/format";
import { formatPesos } from "@/lib/pesos";
import { cn } from "@/lib/utils";

export function PestanaComprobantes({ proveedorId, puedeEscribir, activa }: { proveedorId: string; puedeEscribir: boolean; activa: boolean }) {
  const [lista, setLista] = useState<Comprobante[] | null>(null);
  const [abierto, setAbierto] = useState<string | null>(null);
  const recargar = useCallback(() => { void listarComprobantes(proveedorId).then(setLista); }, [proveedorId]);
  useEffect(() => { if (activa) recargar(); }, [activa, recargar]);

  async function borrar(c: Comprobante) {
    const nombre = nombreComprobante(c.tipo, c.punto_venta, c.numero);
    const extra = c.pago_id ? " La deuda que generó en Pagos no se borra: anulala ahí si corresponde." : "";
    if (!(await confirmar({ titulo: "¿Eliminar este comprobante?", mensaje: `Se eliminan ${nombre} y sus renglones. La foto queda en Documentos.${extra}`, confirmar: "Eliminar", peligro: true }))) return;
    const r = await eliminarComprobante(c.id);
    if (!r.ok) await avisar("No se pudo eliminar", r.message); else recargar();
  }

  if (lista === null) return <p className="py-8 text-center text-ink-40">Cargando…</p>;
  if (!lista.length) return (
    <div className="grid place-items-center rounded-2xl bg-wash px-6 py-10 text-center"><div><ReceiptText className="mx-auto mb-2 size-7 text-ink-40" strokeWidth={1.5} /><p className="font-semibold">Todavía no hay comprobantes</p><p className="text-ink-40">Usá «Cargar comprobante» en la pantalla de Proveedores.</p></div></div>
  );
  return (
    <ul className="space-y-2">
      {lista.map((c) => (
        <li key={c.id} className="rounded-xl border border-line bg-white">
          <div className="flex items-center gap-3 p-3">
            <button type="button" aria-expanded={abierto === c.id} onClick={() => setAbierto(abierto === c.id ? null : c.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
              <ChevronDown className={cn("size-4 flex-none text-ink-40 transition-transform", abierto === c.id && "rotate-180")} />
              <span className="min-w-0"><b className="block truncate text-sm font-medium">{nombreComprobante(c.tipo, c.punto_venta, c.numero)}</b><span className="text-xs text-ink-40">{fechaLarga(c.fecha)} · {c.comprobante_items.length} renglones</span></span>
              <span className="ml-auto font-medium tabular-nums">{formatPesos(c.total)}</span>
            </button>
            {puedeEscribir && <button type="button" aria-label="Eliminar comprobante" onClick={() => borrar(c)} className="grid size-8 flex-none place-items-center rounded-lg text-ink-40 hover:bg-black/5 hover:text-[#c0392b]"><Trash2 className="size-4" /></button>}
          </div>
          {abierto === c.id && (
            <table className="w-full border-t border-line text-sm">
              <tbody>
                {c.comprobante_items.map((i) => (
                  <tr key={i.id} className="border-b border-line last:border-0">
                    <td className="px-3 py-2">{i.descripcion}{i.codigo && <span className="ml-2 text-xs text-ink-40">{i.codigo}</span>}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-ink-60">{i.cantidad != null && `${i.cantidad.toLocaleString("es-AR")} × `}{i.precio_unitario != null && formatPesos(i.precio_unitario)}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{i.importe != null ? formatPesos(i.importe) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </li>
      ))}
    </ul>
  );
}
