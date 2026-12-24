"use client";
import { confirmar } from "@/lib/confirmar";
import { Checkbox } from "@/components/ui/checkbox";
import { AnimatePresence, motion } from "motion/react";
import { Bot, Check, ChevronDown, Copy, KeyRound, Plug, ShieldCheck, Unplug } from "lucide-react";
import { useState } from "react";
import { crearTokenMcp, configurarMcp, revocarMcp, revocarTodasMcp } from "@/app/(app)/configuracion/mcp/actions";
import { Conector } from "@/components/mcp/conector";
import { InvitacionMcp } from "@/components/mcp/invitacion";
import { Drawer } from "@/components/ui/drawer";
import { Field } from "@/components/ui/fields";
import { Badge, Empty, Segmented, btnGhost, btnPrimary, type Tono } from "@/components/ui/page";
import { AVISO_EMPRESA, CONSIDERACIONES } from "@/lib/mcp/consideraciones";
import { cn } from "@/lib/utils";
import { useAccion } from "./use-accion";

export type Conexion = { id: string; kind: string; label: string; clientName: string | null; status: string; endReason: string | null; requests: number; creada: string; ultimo: string | null; vence: string | null; persona: string; mia: boolean };
export type Actividad = { id: number; tool: string; ok: boolean; filas: number; ms: number; cuando: string; persona: string; conexion: string };

const ESTADO: Record<string, [string, Tono]> = { activa: ["Activa", "green"], revocada: ["Revocada", "red"], vencida: ["Vencida", "yellow"] };
const MOTIVO: Record<string, string> = { manual: "revocada por su dueño", admin: "revocada por un administrador", desactivado: "se apagó la función", vida_maxima: "venció a los 30 días", inactividad: "7 días sin uso", rol: "ya no está en la empresa" };

function Copiar({ texto, etiqueta = "Copiar", className }: { texto: string; etiqueta?: string; className?: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button type="button" onClick={async () => { await navigator.clipboard.writeText(texto); setOk(true); setTimeout(() => setOk(false), 1600); }}
      className={cn("inline-flex h-8 items-center gap-1.5 rounded-lg bg-ink px-3 text-xs font-medium text-white transition-transform active:scale-95", className)}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span key={ok ? "ok" : "no"} initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.6 }} transition={{ duration: 0.12 }}>
          {ok ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
        </motion.span>
      </AnimatePresence>
      {ok ? "Copiado" : etiqueta}
    </button>
  );
}

function Codigo({ texto }: { texto: string }) {
  return (
    <div className="relative rounded-xl bg-ink p-4 pr-24 font-mono text-[12.5px] leading-6 text-[#f5f5f4]">
      <pre className="overflow-x-auto whitespace-pre-wrap break-all">{texto}</pre>
      <Copiar texto={texto} className="absolute right-3 top-3 bg-white/15 hover:bg-white/25" />
    </div>
  );
}

type Cliente = "claude" | "chatgpt" | "code" | "cursor" | "codex" | "otro";
function Pasos({ cliente, url }: { cliente: Cliente; url: string }) {
  const ol = "list-decimal space-y-1.5 pl-5 text-ink-60";
  switch (cliente) {
    case "claude": return (<div className="space-y-3"><ol className={ol}><li>En Claude abrí <b className="text-ink">Configuración → Conectores</b> y elegí <b className="text-ink">Agregar conector personalizado</b>.</li><li>Poné el nombre <b className="text-ink">ContadurIA</b> y pegá esta dirección.</li><li>Tocá <b className="text-ink">Conectar</b>: se abre ContadurIA para que autorices con tu usuario.</li></ol><Codigo texto={url} /></div>);
    case "chatgpt": return (<div className="space-y-3"><ol className={ol}><li>En ChatGPT abrí <b className="text-ink">Configuración → Conectores</b> y activá el <b className="text-ink">Modo desarrollador</b> (según tu plan).</li><li>Creá un conector nuevo, pegá esta dirección y elegí autenticación <b className="text-ink">OAuth</b>.</li><li>Autorizá con tu usuario de ContadurIA cuando se abra la pantalla.</li></ol><Codigo texto={url} /></div>);
    case "code": return (<div className="space-y-3"><ol className={ol}><li>Corré este comando en tu terminal.</li><li>Dentro de Claude Code escribí <b className="text-ink">/mcp</b>, elegí <b className="text-ink">contaduria</b> y autenticá: se abre el navegador.</li></ol><Codigo texto={`claude mcp add --transport http contaduria ${url}`} /></div>);
    case "cursor": return (<div className="space-y-3"><ol className={ol}><li>Abrí <b className="text-ink">Cursor → Settings → MCP</b> o editá <b className="text-ink">~/.cursor/mcp.json</b>.</li><li>Agregá este servidor y autorizá cuando Cursor lo pida.</li></ol><Codigo texto={`{\n  "mcpServers": {\n    "contaduria": { "url": "${url}" }\n  }\n}`} /></div>);
    case "codex": return (<div className="space-y-3"><ol className={ol}><li>Creá un <b className="text-ink">token personal</b> (botón de abajo) y guardalo en una variable de entorno.</li><li>Agregá esto a <b className="text-ink">~/.codex/config.toml</b>.</li></ol><Codigo texto={`export CONTADURIA_MCP_TOKEN="cmcp_…"\n\n[mcp_servers.contaduria]\nurl = "${url}"\nbearer_token_env_var = "CONTADURIA_MCP_TOKEN"`} /></div>);
    default: return (<div className="space-y-3"><ol className={ol}><li>Cualquier cliente MCP con transporte HTTP sirve.</li><li>Creá un <b className="text-ink">token personal</b> y enviálo en el encabezado <b className="text-ink">Authorization</b>.</li></ol><Codigo texto={`URL:      ${url}\nHeader:   Authorization: Bearer cmcp_…`} /></div>);
  }
}

function TokenModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [label, setLabel] = useState("Token personal");
  const [leyo, setLeyo] = useState(false);
  const [abierto, setAbierto] = useState(false);
  const [acepto, setAcepto] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const { pending, aviso, run } = useAccion();
  const cerrar = () => { onClose(); setTimeout(() => { setToken(null); setAcepto(false); setLeyo(false); setAbierto(false); }, 250); };
  return (
    <Drawer open={open} onClose={cerrar} title={token ? "Tu token" : "Crear token personal"} width={520}>
      {token ? (
        <div className="flex flex-col gap-4 overflow-auto p-6 pt-2">
          <p className="rounded-lg bg-snow-yellow px-4 py-3 text-sm">Se muestra <b>una sola vez</b>. Copialo ahora y guardalo en un lugar seguro: si lo perdés, creá otro.</p>
          <Codigo texto={token} />
          <p className="text-xs text-ink-40">Vence a los 30 días. Podés revocarlo cuando quieras desde esta pantalla.</p>
          <button onClick={cerrar} className={btnPrimary}>Listo, ya lo guardé</button>
        </div>
      ) : (
        <form className="flex min-h-0 flex-col gap-4 overflow-auto p-6 pt-2" onSubmit={(e) => { e.preventDefault(); run(async () => { const r = await crearTokenMcp(label, acepto); if (r.ok) setToken(r.token); return r; }); }}>
          <Field label="Para qué lo vas a usar" value={label} maxLength={60} onChange={(e) => setLabel(e.target.value)} placeholder="Codex en mi notebook" />
          <fieldset className="rounded-xl border border-line p-3">
            <button type="button" onClick={() => { setAbierto((a) => !a); setLeyo(true); }} aria-expanded={abierto} className="flex w-full items-center justify-between text-left font-medium">
              Consideraciones a tener en cuenta
              <ChevronDown className={cn("size-4 transition-transform", abierto && "rotate-180")} />
            </button>
            <AnimatePresence initial={false}>
              {abierto ? (
                <motion.ol initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="mt-3 max-h-56 list-decimal space-y-3 overflow-auto pl-5 pr-1 text-sm">
                  {CONSIDERACIONES.map((c) => <li key={c.id}><b>{c.titulo}.</b> <span className="text-ink-60">{c.texto}</span></li>)}
                </motion.ol>
              ) : !leyo && <p className="mt-1 text-xs text-ink-40">Abrilas y leelas para poder aceptar.</p>}
            </AnimatePresence>
          </fieldset>
          <Checkbox className={cn("text-sm", !leyo && "opacity-50")} disabled={!leyo} checked={acepto} onChange={setAcepto} label="Leí las consideraciones y acepto que los datos que consulte el agente salen de ContadurIA hacia su proveedor." />
          {aviso}
          <button disabled={pending || !acepto} className={btnPrimary}>{pending ? "Creando…" : "Crear token"}</button>
        </form>
      )}
    </Drawer>
  );
}

export function McpSection({ url, activo, esAdmin, conexiones, actividad }: { url: string; activo: boolean; esAdmin: boolean; conexiones: Conexion[]; actividad: Actividad[] }) {
  const [cliente, setCliente] = useState<Cliente>("claude");
  const [token, setToken] = useState(false);
  const [aceptoEmpresa, setAceptoEmpresa] = useState(false);
  const { pending, run, aviso } = useAccion();
  const vivas = conexiones.filter((c) => c.status === "activa");

  return (
    <>
      {aviso}
      <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="relative overflow-hidden rounded-card bg-wash p-6">
        <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-[radial-gradient(closest-side,rgba(251,146,60,.28),transparent)]" />
        <div className="relative grid gap-6 md:grid-cols-[auto_1fr] md:items-center">
          <Conector izquierda={<Bot className="size-9 text-ink" strokeWidth={1.5} />} activo={activo} />
          <div>
            <div className="mb-1 flex items-center gap-2">
              <h2 className="text-lg font-semibold">MCP Connect</h2>
              <Badge tone={activo ? "green" : "gray"}>{activo ? "Activo" : "Apagado"}</Badge>
            </div>
            <p className="text-ink-60">Conectá Claude, ChatGPT, Cursor, Codex o cualquier agente compatible con MCP para consultar tus proveedores, stock, costos, impuestos y pagos en lenguaje natural. Solo lectura.</p>
            {activo && esAdmin && (
              <button disabled={pending} onClick={async () => { if (await confirmar({ titulo: "¿Apagar la conexión de agentes?", mensaje: "Se cortan todas las conexiones y nadie podrá conectar agentes hasta que la vuelvas a activar.", confirmar: "Apagar", peligro: true })) run(() => configurarMcp(false, false), "Función apagada."); }} className={cn(btnGhost, "-ml-4 mt-2 h-8 text-sm")}><Unplug className="size-4" /> Apagar para toda la empresa</button>
            )}
          </div>
        </div>
      </motion.section>

      {!activo && <InvitacionMcp />}

      {!activo ? (
        <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.06 }} className="rounded-card bg-wash p-5">
          <h2 className="mb-1 flex items-center gap-2 font-semibold"><ShieldCheck className="size-4" /> Activar la conexión de agentes</h2>
          {esAdmin ? (
            <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); run(() => configurarMcp(true, aceptoEmpresa), "Función activada.", () => setAceptoEmpresa(false)); }}>
              <p className="rounded-lg bg-snow-yellow px-4 py-3 text-sm">{AVISO_EMPRESA}</p>
              <Checkbox className="text-sm" checked={aceptoEmpresa} onChange={setAceptoEmpresa} label="Leí el aviso y acepto activar la conexión de agentes para esta empresa." />
              <button disabled={pending || !aceptoEmpresa} className={btnPrimary}><Plug className="size-4" /> Activar MCP</button>
            </form>
          ) : <p className="text-ink-60">Está apagada. Pedile a un administrador de tu empresa que la active.</p>}
        </motion.section>
      ) : (
        <>
          <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.06 }} className="rounded-card bg-wash p-5">
            <h2 className="mb-1 font-semibold">Dirección del servidor</h2>
            <p className="mb-3 text-ink-40">Es la única dirección que necesita cualquier agente.</p>
            <div className="flex items-center gap-2 rounded-xl border border-line bg-white p-2 pl-4">
              <code className="min-w-0 flex-1 truncate font-mono text-sm">{url}</code>
              <Copiar texto={url} etiqueta="Copiar dirección" />
            </div>
          </motion.section>

          <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 }} className="rounded-card bg-wash p-5">
            <h2 className="mb-3 font-semibold">Cómo conectar tu agente</h2>
            <div className="mb-4 overflow-x-auto"><Segmented id="mcp-cliente" value={cliente} onChange={setCliente} options={[["claude", "Claude"], ["chatgpt", "ChatGPT"], ["code", "Claude Code"], ["cursor", "Cursor"], ["codex", "Codex"], ["otro", "Otro"]]} /></div>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={cliente} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }}>
                <Pasos cliente={cliente} url={url} />
              </motion.div>
            </AnimatePresence>
            <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-line pt-4">
              <button onClick={() => setToken(true)} className={btnPrimary}><KeyRound className="size-4" /> Crear token personal</button>
              <span className="text-xs text-ink-40">Para los clientes que no abren el navegador para autorizar.</span>
            </div>
          </motion.section>

          <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.18 }} className="rounded-card bg-wash p-5">
            <div className="mb-3 flex items-center gap-2">
              <h2 className="font-semibold">{esAdmin ? "Conexiones de la empresa" : "Tus conexiones"}</h2>
              {vivas.length > 0 && <Badge tone="green">{vivas.length} activa{vivas.length === 1 ? "" : "s"}</Badge>}
              {vivas.length > 0 && <button disabled={pending} onClick={async () => { if (await confirmar({ titulo: esAdmin ? "¿Revocar todas las conexiones de la empresa?" : "¿Revocar todas tus conexiones?", mensaje: "Los agentes dejan de tener acceso ahora mismo. Para volver a usarlos hay que conectarlos de nuevo.", confirmar: "Revocar todas", peligro: true })) run(() => revocarTodasMcp(!esAdmin), "Conexiones revocadas."); }} className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#c0392b]/[.08] px-3 text-xs font-medium text-[#c0392b] transition-[background-color,color,transform] duration-200 hover:bg-[#c0392b] hover:text-white active:scale-[.97] disabled:opacity-60"><Unplug className="size-3.5" />Revocar todas</button>}
            </div>
            {conexiones.length === 0 ? <Empty icon={Plug} title="Todavía no hay conexiones" text="Cuando conectes un agente, aparece acá." /> : (
              <ul className="space-y-1">
                {conexiones.map((c) => (
                  <li key={c.id} className="flex items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-black/[.03]">
                    <span className="grid size-9 flex-none place-items-center rounded-lg bg-white">{c.kind === "token" ? <KeyRound className="size-4" /> : <Bot className="size-4" />}</span>
                    <span className="min-w-0 flex-1">
                      <b className="block truncate font-medium">{c.label}{c.clientName && c.clientName !== c.label ? ` · ${c.clientName}` : ""}</b>
                      <span className="block truncate text-xs text-ink-40">
                        {esAdmin && `${c.persona} · `}{c.status === "activa" ? `${c.requests} consulta${c.requests === 1 ? "" : "s"} · ${c.ultimo ? `último uso ${c.ultimo}` : "sin uso todavía"} · vence ${c.vence}` : `${MOTIVO[c.endReason ?? ""] ?? ESTADO[c.status]?.[0]} · creada ${c.creada}`}
                      </span>
                    </span>
                    <Badge tone={ESTADO[c.status]?.[1]}>{ESTADO[c.status]?.[0] ?? c.status}</Badge>
                    {c.status === "activa" && (c.mia || esAdmin) && <button disabled={pending} onClick={() => run(() => revocarMcp(c.id), "Conexión revocada.")} className="rounded-lg px-2.5 py-1.5 text-xs text-[#c0392b] hover:bg-black/5">Revocar</button>}
                  </li>
                ))}
              </ul>
            )}
          </motion.section>

          <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.24 }} className="rounded-card bg-wash p-5">
            <h2 className="mb-1 font-semibold">Actividad de los agentes</h2>
            <p className="mb-3 text-ink-40">Cada consulta queda registrada: quién, con qué agente, qué herramienta y cuántas filas.</p>
            {actividad.length === 0 ? <p className="text-ink-40">Sin actividad todavía.</p> : (
              <ul className="divide-y divide-line text-sm">
                {actividad.map((a) => (
                  <li key={a.id} className="flex items-center gap-3 py-2">
                    <span className={cn("size-2 flex-none rounded-full", a.ok ? "bg-[#2e9e6a]" : "bg-[#c0392b]")} />
                    <code className="w-44 flex-none truncate font-mono text-xs">{a.tool}</code>
                    <span className="min-w-0 flex-1 truncate text-ink-60">{a.persona} · {a.conexion}</span>
                    <span className="flex-none text-xs tabular-nums text-ink-40">{a.filas} fila{a.filas === 1 ? "" : "s"} · {a.ms} ms · {a.cuando}</span>
                  </li>
                ))}
              </ul>
            )}
          </motion.section>
        </>
      )}
      <TokenModal open={token} onClose={() => setToken(false)} />
    </>
  );
}
