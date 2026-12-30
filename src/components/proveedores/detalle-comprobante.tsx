"use client";
import { Trash2 } from "lucide-react";
import { eliminarComprobante, type Comprobante } from "@/app/(app)/proveedores/comprobantes-actions";
import { nombreComprobante } from "@/lib/comprobantes";
import { avisar, confirmar } from "@/lib/confirmar";
import { formatPesos } from "@/lib/pesos";

/** Datos leídos de un comprobante (total y renglones), dentro del legajo. */
export function DetalleComprobante({ c, puedeEscribir, onBorrado }: { c: Comprobante; puedeEscribir: boolean; onBorrado: () => void }) {
  async function borrar() {
    const nombre = nombreComprobante(c.tipo, c.punto_venta, c.numero);
    const extra = c.tipo === "nota_credito" ? " Lo que había descontado vuelve a figurar como deuda." : c.pago_id ? " La deuda que generó en Pagos se anula si todavía no la pagaste." : "";
    if (!(await confirmar({ titulo: "¿Eliminar los datos de este comprobante?", mensaje: `Se eliminan los datos y renglones de ${nombre}. El archivo, si está cargado, queda en el legajo.${extra}`, confirmar: "Eliminar", peligro: true }))) return;
    const r = await eliminarComprobante(c.id);
    if (!r.ok) await avisar("No se pudo eliminar", r.message); else onBorrado();
  }
  return (
    <div className="border-t border-line">
      <table className="w-full text-sm">
        <tbody>
          {c.comprobante_items.map((i) => (
            <tr key={i.id} className="border-b border-line">
              <td className="px-3 py-2">{i.descripcion}{i.codigo && <span className="ml-2 text-xs text-ink-40">{i.codigo}</span>}</td>
              <td className="whitespace-nowrap px-3 py-2 text-ink-60">{i.cantidad != null && `${i.cantidad.toLocaleString("es-AR")} × `}{i.precio_unitario != null && formatPesos(i.precio_unitario)}</td>
              <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{i.importe != null ? formatPesos(i.importe) : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex items-center gap-3 px-3 py-2 text-sm">
        {puedeEscribir && <button type="button" onClick={borrar} className="flex items-center gap-1.5 text-xs text-ink-40 hover:text-[#c0392b]"><Trash2 className="size-3.5" /> Eliminar datos leídos</button>}
        <span className="ml-auto text-ink-60">Total <b className="font-medium tabular-nums text-ink">{formatPesos(c.total)}</b></span>
      </div>
    </div>
  );
}
