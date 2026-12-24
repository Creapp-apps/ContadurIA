"use client";
import { useState, useTransition } from "react";

// Ejecuta una acción de servidor y muestra el resultado en un aviso arriba de la sección.
export function useAccion() {
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, msg?: string, despues?: () => void) => {
    setErr(null); setOkMsg(null);
    start(async () => { const r = await fn(); if (!r.ok) setErr(r.error ?? "No se pudo completar."); else { if (msg) setOkMsg(msg); despues?.(); } });
  };
  const aviso = (err || okMsg) ? <p role={err ? "alert" : "status"} className={`rounded-lg px-4 py-2 text-sm ${err ? "bg-snow-red" : "bg-snow-green"}`}>{err ?? okMsg}</p> : null;
  return { pending, run, aviso };
}
