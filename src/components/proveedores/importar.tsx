"use client";
import { motion } from "motion/react";
import { Check, Download, FileSpreadsheet, TriangleAlert } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { analizarImportacion, confirmarImportacion, type FilaAnalizada } from "@/app/(app)/proveedores/importar";
import { Badge, btnGhost, btnPrimary } from "@/components/ui/page";

const ENCABEZADOS = ["PROVEEDOR", "NOMBRE DEL CONTACTO", "CUIT", "DIRECCIÓN", "CIUDAD", "PROVINCIA", "CÓDIGO POSTAL", "CORREO ELECTRÓNICO", "TELÉFONO", "PÁGINA WEB", "RUBRO", "TIPO DE PROVEEDOR", "IVA", "COMPRA MÍNIMA", "PLAZO DE ENTREGA (DÍAS)", "CONDICIÓN DE PAGO", "PLAZO DE PAGO (DÍAS)", "MEDIO DE PAGO", "CONDICIONES DE ENVÍO", "OBSERVACIONES", "ESTADO"];
const EJEMPLO = ["Calabazas Don Ramón", "Ramón Pérez", "30-71234567-1", "Ruta 12 km 4", "Corrientes", "Corrientes", "3400", "ventas@ejemplo.com", "379 4555-1234", "", "Calabazas", "Jurídica", "Responsable inscripto", "50000", "7", "30 días", "30", "Transferencia", "Retira en fábrica", "", "ACTIVO"];

function bajarPlantilla() {
  const fila = (xs: string[]) => xs.map((x) => `"${x.replace(/"/g, '""')}"`).join(";");
  const blob = new Blob(["\uFEFF" + fila(ENCABEZADOS) + "\r\n" + fila(EJEMPLO) + "\r\n"], { type: "text/csv;charset=utf-8" });
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: "plantilla-proveedores.csv" });
  a.click(); URL.revokeObjectURL(a.href);
}

export function Importar({ onDone }: { onDone: () => void }) {
  const [pending, start] = useTransition();
  const [filas, setFilas] = useState<FilaAnalizada[] | null>(null);
  const [archivo, setArchivo] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [fin, setFin] = useState<{ creados: number; omitidos: number } | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const nuevos = filas?.filter((f) => !f.errores.length && !f.duplicado) ?? [];
  const conError = filas?.filter((f) => f.errores.length) ?? [];
  const repetidos = filas?.filter((f) => !f.errores.length && f.duplicado) ?? [];

  const subir = (file: File | undefined) => {
    if (!file) return;
    setError(null); setFilas(null); setFin(null); setArchivo(file.name);
    const fd = new FormData(); fd.set("archivo", file);
    start(async () => { const r = await analizarImportacion(fd); if (!r.ok) setError(r.error); else setFilas(r.filas); });
  };
  const importar = () => start(async () => {
    setError(null);
    const r = await confirmarImportacion(nuevos.map((f) => ({ fila: f.fila, datos: f.datos })));
    if (!r.ok) setError(r.error); else setFin({ creados: r.creados, omitidos: r.omitidos });
  });

  if (fin) return (
    <div className="grid flex-1 place-items-center px-6 text-center">
      <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}>
        <span className="mx-auto mb-3 grid size-14 place-items-center rounded-full bg-snow-green"><Check className="size-7" /></span>
        <p className="text-xl font-semibold">{fin.creados} {fin.creados === 1 ? "proveedor importado" : "proveedores importados"}</p>
        {fin.omitidos > 0 && <p className="text-ink-40">{fin.omitidos} se omitieron por estar repetidos o inválidos.</p>}
        <button onClick={onDone} className={btnPrimary + " mx-auto mt-5"}>Ver proveedores</button>
      </motion.div>
    </div>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 space-y-4 overflow-auto px-6 pb-6">
        <p className="text-ink-60">Subí el Excel del sistema (hoja «Base de datos») o un CSV con las mismas columnas. Antes de cargar nada te mostramos qué va a pasar con cada fila.</p>
        <div className="flex gap-2">
          <button type="button" onClick={() => input.current?.click()} disabled={pending} className={btnPrimary}><FileSpreadsheet className="size-4" /> {archivo ? "Elegir otro archivo" : "Elegir archivo"}</button>
          <button type="button" onClick={bajarPlantilla} className={btnGhost + " bg-wash"}><Download className="size-4" /> Descargar plantilla</button>
          <input ref={input} type="file" accept=".xlsx,.xlsm,.csv" className="hidden" onChange={(e) => { subir(e.target.files?.[0]); e.target.value = ""; }} />
        </div>
        {archivo && <p className="text-xs text-ink-40">{pending && !filas ? "Leyendo " : ""}{archivo}</p>}
        {error && <p role="alert" className="flex items-start gap-2 rounded-lg bg-snow-red px-3 py-2 text-sm"><TriangleAlert className="mt-0.5 size-4 flex-none" />{error}</p>}

        {filas && (
          <>
            <div className="grid grid-cols-3 gap-3">
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="rounded-card bg-snow-green p-4"><div className="text-2xl font-semibold">{nuevos.length}</div><div className="text-xs">Se van a crear</div></motion.div>
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.06 }} className="rounded-card bg-snow-yellow p-4"><div className="text-2xl font-semibold">{repetidos.length}</div><div className="text-xs">Ya existen</div></motion.div>
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 }} className="rounded-card bg-snow-red p-4"><div className="text-2xl font-semibold">{conError.length}</div><div className="text-xs">Con errores</div></motion.div>
            </div>
            <ul className="divide-y divide-line rounded-card bg-wash">
              {filas.slice(0, 200).map((f) => (
                <li key={f.fila} className="flex items-start gap-3 px-4 py-2.5">
                  <span className="w-9 flex-none pt-0.5 text-xs tabular-nums text-ink-40">#{f.fila}</span>
                  <span className="min-w-0 flex-1"><b className="font-medium">{f.nombre}</b>{f.cuit && <span className="ml-2 text-xs text-ink-40">{f.cuit}</span>}
                    {(f.errores.length > 0 || f.duplicado) && <span className="block text-xs text-ink-60">{[...f.errores, f.duplicado].filter(Boolean).join(" ")}</span>}</span>
                  {f.errores.length ? <Badge tone="red">Error</Badge> : f.duplicado ? <Badge tone="yellow">Ya existe</Badge> : <Badge tone="green">Nuevo</Badge>}
                </li>
              ))}
            </ul>
            {filas.length > 200 && <p className="text-xs text-ink-40">Mostrando las primeras 200 de {filas.length}. Se procesan todas.</p>}
          </>
        )}
      </div>
      <div className="flex items-center gap-3 border-t border-line px-6 py-4">
        <button type="button" onClick={onDone} className={btnGhost + " ml-auto"}>Cancelar</button>
        <button type="button" onClick={importar} disabled={pending || nuevos.length === 0} className={btnPrimary}>
          {pending && filas ? "Importando…" : `Importar ${nuevos.length || ""} ${nuevos.length === 1 ? "proveedor" : "proveedores"}`.replace("  ", " ")}
        </button>
      </div>
    </div>
  );
}
