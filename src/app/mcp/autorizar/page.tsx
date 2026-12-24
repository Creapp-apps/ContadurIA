import Link from "next/link";
import { headers } from "next/headers";
import { Suspense } from "react";
import { ConsentScreen } from "@/components/mcp/consent-screen";
import { getContext } from "@/lib/auth";
import { CONSIDERACIONES, VERSION } from "@/lib/mcp/consideraciones";
import { origenDe } from "@/lib/mcp/http";
import { validarPedido } from "@/lib/mcp/oauth";

const ROL: Record<string, string> = { owner: "Dueño", admin: "Administrador", operator: "Operador", viewer: "Solo lectura" };

function Aviso({ titulo, texto, enlace }: { titulo: string; texto: string; enlace?: [string, string] }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-wash p-6">
      <div className="w-full max-w-md rounded-[28px] bg-white p-8 text-center">
        <h1 className="mb-2 text-xl font-semibold">{titulo}</h1>
        <p className="text-ink-60">{texto}</p>
        {enlace && <Link href={enlace[0]} className="mt-5 inline-flex h-10 items-center rounded-lg bg-ink px-4 font-medium text-white">{enlace[1]}</Link>}
      </div>
    </main>
  );
}

async function Pantalla({ q }: { q: Promise<Record<string, string | undefined>> }) {
  const params = await q;
  const h = await headers();
  const origen = origenDe(new Request("http://x", { headers: h }));
  const v = validarPedido(params, origen);
  if (!v.ok) return <Aviso titulo="No se pudo abrir la conexión" texto={`${v.error} Volvé a tu agente e intentá conectar de nuevo.`} />;

  const { supabase, orgId, orgNombre, rol, user } = await getContext();
  const { data: org } = await supabase.from("organizations").select("mcp_activo").eq("id", orgId).single();
  if (!org?.mcp_activo) return <Aviso titulo="La conexión de agentes está apagada" texto={`En ${orgNombre} todavía no se activó esta función. Un administrador puede hacerlo desde Configuración.`} enlace={["/configuracion/mcp", "Ir a Configuración"]} />;

  const limpios = Object.fromEntries(Object.entries(params).filter((e): e is [string, string] => typeof e[1] === "string"));
  const destino = new URL(v.pedido.redirectUri);
  const persona = (user.user_metadata?.full_name as string | undefined) || user.email || "tu usuario";
  return <ConsentScreen params={limpios} cliente={v.pedido.cliente.name} destino={destino.protocol.startsWith("http") ? destino.host : destino.protocol.replace(":", "")} empresa={orgNombre} persona={persona} rol={ROL[rol] ?? rol} version={VERSION} items={CONSIDERACIONES} />;
}

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  return <Suspense fallback={<main className="min-h-dvh bg-wash" />}><Pantalla q={searchParams} /></Suspense>;
}
