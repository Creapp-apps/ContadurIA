import { formatPesos } from "@/lib/pesos";

export type DatosMensaje = { numero: number; contacto: string; empresa: string; total: number; items: string[]; totalTexto?: string };

const hola = (d: DatosMensaje) => `¡Hola${d.contacto ? ` ${d.contacto}` : ""}! 👋 Te escribo de *${d.empresa}*.`;
const pedido = (d: DatosMensaje) => `pedido *#${String(d.numero).padStart(5, "0")}*`;

export const PLANTILLAS: readonly { id: string; titulo: string; texto: (d: DatosMensaje) => string }[] = [
  { id: "pedido", titulo: "📋 Enviar el pedido", texto: (d) => `${hola(d)}\nTe paso el ${pedido(d)}:\n\n${d.items.map((i) => `📦 ${i}`).join("\n")}\n\n💰 Total: ${d.totalTexto ?? formatPesos(d.total)}\n\n¿Me confirmás stock y precios? 🙏` },
  { id: "envio", titulo: "🚚 Consultar envío", texto: (d) => `${hola(d)}\nPor el ${pedido(d)}: 🚚\n\n• ¿Cuánto sale el envío?\n• ¿Por qué transporte sale?\n• ¿Qué día lo podés despachar? 📅` },
  { id: "costos", titulo: "💰 Revisar costos", texto: (d) => `${hola(d)}\nEstoy revisando el ${pedido(d)} (${formatPesos(d.total)}) 🧾\n\n¿Los precios siguen vigentes? ¿Hay algún otro cargo que tenga que sumar? 🤔` },
  { id: "ok", titulo: "✅ Confirmar y pedir despacho", texto: (d) => `${hola(d)}\n✅ Confirmamos el ${pedido(d)} por ${formatPesos(d.total)}.\n\nCuando lo despaches avisame, así lo marco en camino 🚚 ¡Gracias! 🙌` },
];

/** Número en el formato que pide WhatsApp para Argentina (549 + área + número). null = no alcanza para un celular. */
export function numeroWhatsApp(telefono: string | null): string | null {
  let d = (telefono ?? "").replace(/\D/g, "").replace(/^00/, "");
  const internacional = (telefono ?? "").trim().startsWith("+");
  if (internacional && !d.startsWith("54")) return d.length >= 10 ? d : null;
  if (d.startsWith("54") && d.length >= 12) d = d.slice(2).replace(/^9/, "");
  d = d.replace(/^0/, "");
  if (d.length === 12) d = d.replace(/^(\d{2,4}?)15/, "$1"); // "011 15 …" → sin el 15
  return d.length === 10 ? `549${d}` : null;
}

export const enlaceWhatsApp = (numero: string, texto: string) => `https://api.whatsapp.com/send?phone=${numero}&text=${encodeURIComponent(texto)}`;
