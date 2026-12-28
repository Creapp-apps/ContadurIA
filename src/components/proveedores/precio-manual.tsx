"use client";
import { useEffect, useState } from "react";
import { guardarPrecioManual, historialPrecio, type CambioPrecio, type Precio } from "@/app/(app)/proveedores/archivos-actions";
import { InputMask } from "@/components/ui/input-mask";
import { btnGhost, btnPrimary } from "@/components/ui/page";
import { Select } from "@/components/ui/select";
import { codigoIva, deCodigoIva, estadoIva, OPCIONES_IVA, type ReglaIva } from "@/lib/iva";
import { formatPesos, parsePesos } from "@/lib/pesos";

const input = "h-9 w-full rounded-lg border border-line bg-white px-2 text-sm outline-none focus:ring-2 focus:ring-ink/10";

export function FilaEdicion({ proveedorId, precio, regla, onFin }: { proveedorId: string; precio?: Precio; regla: ReglaIva; onFin: (guardado: boolean) => void }) {
  const [f, setF] = useState({ codigo: precio?.codigo ?? "", producto: precio?.producto ?? "", unidad: precio?.unidad ?? "", precio: precio ? formatPesos(precio.precio) : "" });
  const [error, setError] = useState<string | null>(null);
  const [elegido, setElegido] = useState("");
  const actual = estadoIva(precio ?? { incluye_iva: null, iva_alicuota: null }, regla);
  const iva = regla.siempreIncluido ? "inc" : elegido || codigoIva(actual.incluido, actual.alicuota);
  const [guardando, setGuardando] = useState(false);

  async function guardar() {
    if (guardando) return;
    const valor = f.precio.replace(/[$\s]/g, "") ? parsePesos(f.precio) : NaN;
    if (Number.isNaN(valor)) { setError("Ingresá un precio válido."); return; }
    if (!iva) { setError("Indicá si el precio incluye IVA."); return; }
    setGuardando(true); setError(null);
    const r = await guardarPrecioManual(proveedorId, { id: precio?.id, ...f, precio: valor, ...deCodigoIva(iva) }).catch(() => ({ ok: false, message: "Falló la conexión. Probá de nuevo." }));
    setGuardando(false);
    if (!r.ok) { setError(r.message ?? "No pudimos guardar el precio."); return; }
    onFin(true);
  }

  return (
    // Sin <form>: esta fila vive dentro del formulario del proveedor y un formulario anidado recarga la página sin guardar.
    <div className="space-y-2" onKeyDown={(e) => {
      if (e.key !== "Enter" || e.nativeEvent.isComposing || (e.target as HTMLElement).tagName !== "INPUT") return;
      e.preventDefault(); e.stopPropagation(); void guardar();
    }}>
      <div className="grid grid-cols-[6rem_1fr_5rem_7rem_9rem] gap-2">
        <input className={input} aria-label="Código de producto" placeholder="Código" value={f.codigo} onChange={(e) => setF({ ...f, codigo: e.target.value })} />
        <input className={input} aria-label="Producto" placeholder="Producto" autoFocus={!precio} value={f.producto} onChange={(e) => setF({ ...f, producto: e.target.value })} />
        <input className={input} aria-label="Unidad" placeholder="Unidad" value={f.unidad} onChange={(e) => setF({ ...f, unidad: e.target.value })} />
        <InputMask mascara="pesos" className={input + " tabular-nums"} aria-label="Precio" placeholder="$" autoFocus={!!precio} value={f.precio} onChange={(e) => setF({ ...f, precio: e.currentTarget.value })} />
        <Select value={iva} onChange={setElegido} options={OPCIONES_IVA} placeholder="¿Incluye IVA?" disabled={regla.siempreIncluido} className="h-9 text-xs" aria-label="IVA" />
      </div>
      <div className="flex items-center justify-end gap-2">
        {error && <p role="alert" className="mr-auto text-xs text-[#c0392b]">{error}</p>}
        <button type="button" className={btnGhost + " h-9"} onClick={() => onFin(false)}>Cancelar</button>
        <button type="button" onClick={() => void guardar()} disabled={guardando} className={btnPrimary + " h-9"}>{guardando ? "Guardando…" : "Guardar"}</button>
      </div>
    </div>
  );
}

const cuando = (iso: string) => new Date(iso).toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" });

export function FilaHistorial({ precioId, version }: { precioId: string; version: number }) {
  const [cambios, setCambios] = useState<CambioPrecio[] | null>(null);
  useEffect(() => { let vivo = true; void historialPrecio(precioId).then((d) => vivo && setCambios(d)); return () => { vivo = false; }; }, [precioId, version]);
  if (!cambios) return <p className="text-xs text-ink-40">Cargando…</p>;
  if (!cambios.length) return <p className="text-xs text-ink-40">Este precio nunca se modificó.</p>;
  return (
    <ul className="space-y-1 text-xs">
      {cambios.map((c) => (
        <li key={c.id} className="flex gap-2 tabular-nums"><span className="text-ink-40">{cuando(c.created_at)}</span><span>{formatPesos(Number(c.precio_anterior))} → <b className="font-medium">{formatPesos(Number(c.precio_nuevo))}</b></span><span className="ml-auto text-ink-40">{c.usuario_nombre ?? "—"}</span></li>
      ))}
    </ul>
  );
}
