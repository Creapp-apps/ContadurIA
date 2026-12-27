/** A qué producto ya cargado corresponde cada fila nueva: por código y, si no, por nombre (y unidad). */
export type Existente = { id: string; codigo: string | null; producto: string; unidad: string | null; created_at: string };
export type Entrante = { codigo: string; producto: string; unidad: string };

const norm = (s: string | null | undefined) => (s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

export function buscarExistente(e: Entrante, lista: Existente[]): Existente | undefined {
  // Si hay repetidos de cargas anteriores, se actualiza el más nuevo.
  const nuevos = [...lista].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const codigo = norm(e.codigo), nombre = norm(e.producto), unidad = norm(e.unidad);
  if (codigo) { const x = nuevos.find((l) => norm(l.codigo) === codigo); if (x) return x; }
  return nuevos.find((l) =>
    norm(l.producto) === nombre
    && !(codigo && l.codigo) // códigos distintos = productos distintos
    && !(unidad && l.unidad && norm(l.unidad) !== unidad)); // «caja» y «unidad» no son el mismo precio
}

/** Nombre abreviado («chaira» por «Chaira de acero»): se sugiere, no se aplica solo. Solo si hay un único candidato. */
export function sugerirExistente(e: Entrante, lista: Existente[]): Existente | undefined {
  const palabras = norm(e.producto).split(" ").filter(Boolean);
  if (!palabras.length) return;
  const candidatos = lista.filter((l) => { const n = norm(l.producto).split(" "); return palabras.every((p) => n.includes(p)); });
  return candidatos.length === 1 ? candidatos[0] : undefined;
}
