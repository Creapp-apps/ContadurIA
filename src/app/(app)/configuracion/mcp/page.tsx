import { headers } from "next/headers";
import { Suspense } from "react";
import { McpSection, type Actividad, type Conexion } from "@/components/config/mcp-section";
import { Cargando } from "@/components/shell/cargando";
import { getContext } from "@/lib/auth";
import { origenDe } from "@/lib/mcp/http";

const fmt = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso)) : null;

async function Datos() {
  const { supabase, orgId, rol, user } = await getContext();
  const h = await headers();
  const origen = origenDe(new Request("http://x", { headers: h }));
  const [{ data: org }, { data: cons }, { data: aud }, { data: miembros }] = await Promise.all([
    supabase.from("organizations").select("mcp_activo").eq("id", orgId).single(),
    supabase.from("mcp_connections").select("id, user_id, kind, label, client_name, status, created_at, authorized_at, expires_at, last_used_at, request_count, end_reason")
      .eq("org_id", orgId).order("created_at", { ascending: false }).limit(50),
    supabase.from("mcp_audit").select("id, connection_id, user_id, tool, result, row_count, duration_ms, at").eq("org_id", orgId).order("at", { ascending: false }).limit(40),
    supabase.rpc("miembros_de", { p_org: orgId }),
  ]);
  const nombre = new Map((miembros ?? []).map((m) => [m.user_id, m.nombre ?? m.email]));
  const etiqueta = new Map((cons ?? []).map((c) => [c.id, c.label]));
  const conexiones: Conexion[] = (cons ?? []).filter((c) => c.status !== "pendiente").map((c) => ({ id: c.id, kind: c.kind, label: c.label, clientName: c.client_name, status: c.status, endReason: c.end_reason, requests: c.request_count, creada: fmt(c.created_at) ?? "", ultimo: fmt(c.last_used_at), vence: fmt(c.expires_at), persona: nombre.get(c.user_id) ?? "—", mia: c.user_id === user.id }));
  const actividad: Actividad[] = (aud ?? []).map((a) => ({ id: a.id, tool: a.tool, ok: a.result === "ok", filas: a.row_count, ms: a.duration_ms, cuando: fmt(a.at) ?? "", persona: nombre.get(a.user_id) ?? "—", conexion: etiqueta.get(a.connection_id) ?? "—" }));
  return <McpSection url={`${origen}/api/mcp`} activo={!!org?.mcp_activo} esAdmin={["owner", "admin"].includes(rol)} conexiones={conexiones} actividad={actividad} />;
}
export default function Page() {
  return <Suspense fallback={<Cargando ruta="/configuracion" />}><Datos /></Suspense>;
}
