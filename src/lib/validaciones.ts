const PREFIJOS_CUIT = ["20", "23", "24", "27", "30", "33", "34"];

/** CUIT/CUIL: 11 dígitos, prefijo válido y dígito verificador (módulo 11). */
export function cuitValido(c: string) {
  const d = c.replace(/\D/g, "");
  if (d.length !== 11 || /^0+$/.test(d) || !PREFIJOS_CUIT.includes(d.slice(0, 2))) return false;
  const pesos = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
  const suma = pesos.reduce((s, p, i) => s + p * Number(d[i]), 0);
  let v = 11 - (suma % 11);
  if (v === 11) v = 0;
  if (v === 10) return false;
  return v === Number(d[10]);
}
export const telefonoValido = (t: string) => { const n = t.replace(/\D/g, "").length; return n >= 8 && n <= 13; };
export const cpValido = (c: string) => /^\d{4}$/.test(c.trim());
export const emailValido = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e.trim());
export const urlValida = (u: string) => /^(https?:\/\/)?([\w-]+\.)+[a-z]{2,}(\/\S*)?$/i.test(u.trim());
