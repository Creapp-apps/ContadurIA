// Datos de ejemplo. Se reemplazan por consultas a Supabase en el MVP.
export const meses = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
export const compras = [31, 34, 29, 38, 41, 36, 44, 47, 43, 52, 49, 48.6];
export const pagos = [28, 30, 31, 33, 36, 38, 39, 42, 44, 45, 47, 46];

export const kpis = [
  { id: "compras", label: "Compras del mes", value: 48.6, decimals: 1, prefix: "$", suffix: " M", delta: "+11,2%", up: true, tone: "blue" },
  { id: "deuda", label: "Deuda proveedores", value: 18.3, decimals: 1, prefix: "$", suffix: " M", delta: "+4,1%", up: true, tone: "gray" },
  { id: "costo", label: "Costo real / unidad", value: 9870, decimals: 0, prefix: "$", suffix: "", delta: "−2,3%", up: false, tone: "violet" },
  { id: "margen", label: "Margen bruto", value: 38.4, decimals: 1, prefix: "", suffix: "%", delta: "+1,8 pp", up: true, tone: "gray" },
] as const;

export const costoUnidad = [
  { label: "Calabaza", value: 3420, color: "var(--c-calabaza)" },
  { label: "Virola alpaca", value: 2150, color: "var(--c-virola)" },
  { label: "Cuero", value: 1380, color: "var(--c-cuero)" },
  { label: "Mano de obra", value: 1340, color: "var(--c-mano)" },
  { label: "Flete", value: 620, color: "var(--c-flete)" },
  { label: "Packaging", value: 550, color: "var(--c-pack)" },
  { label: "Perc. IIBB", value: 410, color: "var(--c-iibb)" },
];

export const proveedores = [
  { sigla: "YS", nombre: "Yerbatera del Sur", total: 142.6 },
  { sigla: "CD", nombre: "Calabazas Don Ramón", total: 110.2 },
  { sigla: "PL", nombre: "Packaging Litoral", total: 73.9 },
];

export const pedidos = [
  { proveedor: "Yerbatera del Sur", estado: "Recibido" },
  { proveedor: "Calabazas Don Ramón", estado: "En camino" },
  { proveedor: "Packaging Litoral", estado: "Confirmado" },
] as const;

export const vencimientos = [
  { dia: "26", texto: "Yerbatera del Sur · $4,28 M", cuando: "Mañana", tone: "red" },
  { dia: "29", texto: "Calabazas D. Ramón · $2,92 M", cuando: "En 5 días", tone: "yellow" },
  { dia: "03", texto: "Packaging Litoral · $1,34 M", cuando: "En 10 días", tone: "blue" },
  { dia: "08", texto: "Logística Andina · $0,99 M", cuando: "En 15 días", tone: "blue" },
] as const;

export const auditoria = [
  { quien: "SM", texto: "Seba cargó pedido #214", cuando: "Hace 4 min", vivo: true },
  { quien: "EM", texto: "Emi modificó plazo de pago", cuando: "Hace 1 h · Packaging Litoral", vivo: false },
  { quien: "SM", texto: "Seba creó un proveedor", cuando: "Ayer · Logística Andina", vivo: false },
];

export const impuestos = [
  { sigla: "%", texto: "IVA crédito fiscal · $6,2 M", detalle: "62% recuperable", tone: "green" },
  { sigla: "%", texto: "Percepciones · $2,2 M", detalle: "22% del total", tone: "blue" },
] as const;
