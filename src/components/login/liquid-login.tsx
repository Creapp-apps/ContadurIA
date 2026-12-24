"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { crearCuenta, ingresar } from "@/app/login/actions";
import { bienvenida } from "@/lib/bienvenida";
import { emailValido } from "@/lib/validaciones";
import { cn } from "@/lib/utils";

// Login líquido. El panel naranja es una superficie de resortes amortiguados: 31 nodos a lo largo del borde, cada uno
// tira hacia su objetivo y arrastra a sus vecinos. Al cambiar de modo el panel cubre la tarjeta, cambia el contenido y
// se retira del otro lado; al enviar se queda cubriendo mientras responde el servidor y se retira si hubo un error.
const REPOSO = 0.45, CUBRE = 1.14, N = 30;
const K = 62, C = 8.6, S = 150, DT = 1 / 120; // rigidez, amortiguación (subamortiguado: rebota) y acople entre vecinos

type Modo = "ingresar" | "crear";
type Lado = "izq" | "der";
type Fase = "reposo" | "cubre" | "sostiene" | "vuelve";
type Gota = { x: number; y: number; vx: number; vy: number; r: number; rot: number; vr: number; vida: number; edad: number };
type Api = { ir: (tipo: "cambiar" | "enviar") => void; soltar: () => void };

const TXT = {
  ingresar: { titulo: "Bienvenido de nuevo.", sub: "Ingresá a tu empresa.", hint: "", boton: "Ingresar", alt: "¿Primera vez en ContadurIA?", cambiar: "Crear cuenta", verde: ["Qué bueno", "verte."], verdeSub: "Tus números te esperan.", ok: "Ingresando a tu empresa…" },
  crear: { titulo: "Crear cuenta", sub: "Empecemos.", hint: "Mínimo 8 caracteres", boton: "Crear cuenta", alt: "¿Ya tenés cuenta?", cambiar: "Ingresar", verde: ["Hola,", "bienvenido."], verdeSub: "Es hora de ordenar tus números.", ok: "¡Cuenta creada!" },
} as const;

const input = "h-9 w-full rounded-[9px] border border-transparent bg-wash px-3 text-[12.5px] outline-none transition-shadow placeholder:text-ink-40 focus:border-[#c2410c] focus:bg-white focus:ring-[3px] focus:ring-[#fb923c]/25";
const etiqueta = "mb-1 block text-[10px] font-semibold tracking-[.08em] text-ink-40";

export function LiquidLogin({ next }: { next?: string }) {
  const [modo, setModo] = useState<Modo>("ingresar");
  const [lado, setLado] = useState<Lado>("izq");
  const [error, setError] = useState<string | null>(null);
  const [pendiente, start] = useTransition();
  const router = useRouter();
  const modoRef = useRef<Modo>("ingresar"), ladoRef = useRef<Lado>("izq"), api = useRef<Api | null>(null), reducido = useRef(false);
  const card = useRef<HTMLDivElement>(null), verde = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null);
  const formRef = useRef<HTMLFormElement>(null), vCol = useRef<HTMLDivElement>(null), fCol = useRef<HTMLDivElement>(null), e1 = useRef<HTMLDivElement>(null), e2 = useRef<HTMLDivElement>(null), ok = useRef<HTMLDivElement>(null);
  const d = TXT[modo];

  useEffect(() => {
    reducido.current = matchMedia("(prefers-reduced-motion: reduce)").matches;
    bienvenida.listo(); // si venimos de cerrar sesión, la despedida puede retirarse
    const x = new Float32Array(N + 1).fill(REPOSO), v = new Float32Array(N + 1), ti = new Float32Array(N + 1).fill(REPOSO), arma = new Float32Array(N + 1);
    const gotas: Gota[] = [];
    let fase: Fase = "reposo", tipo: "cambiar" | "enviar" = "cambiar", objetivo = REPOSO, t = 0, sosten = 0, W = 0, H = 0, acc = 0, last = performance.now(), raf = 0;
    const ctx = cv.current!.getContext("2d")!;
    // Next conserva en memoria la página de login al salir (Activity): al volver hay que apagar lo que quedó encendido
    // de la sesión anterior (capa «Ingresando…») y vaciar lo que se escribió, sobre todo la contraseña.
    const okEl = ok.current, formEl = formRef.current;
    const limpiar = () => { okEl?.classList.remove("on"); formEl?.reset(); };
    limpiar();
    const alIniciar = setTimeout(() => setError(null), 0);

    const medir = () => {
      if (!card.current || !cv.current) return;
      const r = card.current.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
      W = r.width; H = r.height; cv.current!.width = W * dpr; cv.current!.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const lanzar = (nuevo: number) => {
      objetivo = nuevo;
      // Retardo ondulado a lo largo del borde: el frente no avanza recto, se curva como un líquido.
      for (let i = 0; i <= N; i++) arma[i] = t + 0.22 * (0.5 + 0.5 * Math.sin(i * 0.33 + (nuevo > 1 ? 0 : 2.2))) + i * 0.0035;
    };
    const retirar = () => { ok.current?.classList.remove("on"); fase = "vuelve"; lanzar(REPOSO); };

    api.current = {
      ir: (tp) => { if (fase !== "reposo") return; tipo = tp; fase = "cubre"; lanzar(CUBRE); },
      soltar: () => { if (fase === "cubre" || fase === "sostiene") retirar(); },
    };

    const paso = () => {
      t += DT;
      for (let i = 0; i <= N; i++) if (t >= arma[i]) ti[i] = objetivo;
      for (let i = 0; i <= N; i++) {
        const a = x[i > 0 ? i - 1 : 1], b = x[i < N ? i + 1 : N - 1];
        v[i] += (K * (ti[i] - x[i]) - C * v[i] + S * (a + b - 2 * x[i])) * DT; x[i] += v[i] * DT;
      }
      if (fase === "cubre") {
        let min = 9; for (let i = 0; i <= N; i++) if (x[i] < min) min = x[i];
        if (min > 1.0) {
          if (tipo === "cambiar") {                      // el panel cubre todo: cambia el contenido y el lado
            const nm: Modo = modoRef.current === "ingresar" ? "crear" : "ingresar", nl: Lado = ladoRef.current === "izq" ? "der" : "izq";
            modoRef.current = nm; ladoRef.current = nl; setModo(nm); setLado(nl); setError(null);
            fase = "vuelve"; lanzar(REPOSO);
          } else { ok.current?.classList.add("on"); fase = "sostiene"; sosten = t + 12; }
        }
      } else if (fase === "sostiene") {
        if (t > sosten) { setError("Tardó demasiado. Probá de nuevo."); retirar(); }
      } else if (fase === "vuelve") {
        let max = 0, vel = 0; for (let i = 0; i <= N; i++) { max = Math.max(max, Math.abs(x[i] - REPOSO)); vel = Math.max(vel, Math.abs(v[i])); }
        if (t > arma[N] + 0.3 && max < 0.004 && vel < 0.01) fase = "reposo";
      }
      // Gotas despedidas del frente cuando se mueve rápido.
      if (fase !== "reposo") for (let i = 0; i <= N; i += 2) {
        if (Math.abs(v[i]) > 1.1 && Math.random() < 0.05) {
          const izq = ladoRef.current === "izq", dir = Math.sign(v[i]) * (izq ? 1 : -1);
          gotas.push({ x: (izq ? x[i] : 1 - x[i]) * W, y: (i / N) * H, vx: dir * (90 + Math.random() * 190), vy: (Math.random() - 0.5) * 140, r: 3 + Math.random() * 5, rot: Math.random() * 3, vr: (Math.random() - 0.5) * 8, vida: 0.7 + Math.random() * 0.5, edad: 0 });
        }
      }
    };

    const dibujar = () => {
      if (!verde.current || !vCol.current || !fCol.current || !e1.current || !e2.current) return;
      const izq = ladoRef.current === "izq", sg = izq ? 1 : -1;
      const px = (i: number) => (izq ? x[i] : 1 - x[i]) * W, py = (i: number) => (i / N) * H, ancla = izq ? 0 : W;
      let p = `M${ancla},0 L${px(0).toFixed(1)},0`;
      for (let i = 1; i <= N; i++) p += ` Q${px(i - 1).toFixed(1)},${py(i - 1).toFixed(1)} ${((px(i - 1) + px(i)) / 2).toFixed(1)},${((py(i - 1) + py(i)) / 2).toFixed(1)}`;
      verde.current!.style.clipPath = `path("${p} L${px(N).toFixed(1)},${H} L${ancla},${H} Z")`;
      let m = 0; for (let i = 0; i <= N; i++) m += x[i]; m /= N + 1;
      vCol.current!.style.opacity = String(Math.max(0, Math.min(1, 1 - (m - REPOSO) / 0.32)));
      fCol.current!.style.opacity = String(Math.max(0, Math.min(1, 1 - (m - REPOSO) / 0.5)));
      e1.current!.style.transform = `translateX(${(m - REPOSO) * 60 * sg}px)`; e2.current!.style.transform = `translateX(${(m - REPOSO) * 90 * sg}px)`;
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = "#fdba74";
      for (let i = gotas.length - 1; i >= 0; i--) {
        const g = gotas[i]; g.edad += 1 / 60;
        if (g.edad > g.vida) { gotas.splice(i, 1); continue; }
        g.x += g.vx / 60; g.y += g.vy / 60; g.vy += 220 / 60; g.vx *= 0.985; g.rot += g.vr / 60;
        ctx.globalAlpha = 1 - g.edad / g.vida; ctx.save(); ctx.translate(g.x, g.y); ctx.rotate(g.rot); ctx.beginPath(); ctx.ellipse(0, 0, g.r * 1.6, g.r, 0, 0, 7); ctx.fill(); ctx.restore();
      }
      ctx.globalAlpha = 1;
    };

    const bucle = (now: number) => {
      acc += Math.min(0.05, (now - last) / 1000); last = now;
      while (acc >= DT) { paso(); acc -= DT; }
      dibujar(); raf = requestAnimationFrame(bucle);
    };
    medir();
    const ro = new ResizeObserver(medir); ro.observe(card.current!);
    raf = requestAnimationFrame(bucle);
    return () => { cancelAnimationFrame(raf); clearTimeout(alIniciar); ro.disconnect(); api.current = null; limpiar(); };
  }, []);

  const cambiarYa = () => {
    const nm: Modo = modoRef.current === "ingresar" ? "crear" : "ingresar", nl: Lado = ladoRef.current === "izq" ? "der" : "izq";
    modoRef.current = nm; ladoRef.current = nl; setModo(nm); setLado(nl); setError(null);
  };
  const cambiar = () => (reducido.current ? cambiarYa() : api.current?.ir("cambiar"));

  const enviar = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pendiente) return;
    const fd = new FormData(e.currentTarget);
    const mail = String(fd.get("email") ?? "").trim(), clave = String(fd.get("password") ?? "");
    if (!mail || !emailValido(mail)) { setError("Ingresá un email válido, por ejemplo nombre@empresa.com."); return; }
    if (clave.length < (modoRef.current === "crear" ? 8 : 1)) { setError(modoRef.current === "crear" ? "La contraseña tiene al menos 8 caracteres." : "Ingresá tu contraseña."); return; }
    setError(null);
    if (!reducido.current) api.current?.ir("enviar");
    start(async () => {
      // Si sale bien, la acción redirige y esta promesa no vuelve; si falla, devuelve el error y el panel se retira.
      const r = modo === "crear" ? await crearCuenta(undefined, fd) : await ingresar(undefined, fd);
      if (r?.error || !r?.destino) { setError(r?.error ?? "No pudimos ingresar. Probá de nuevo."); api.current?.soltar(); return; }
      // La tarjeta ya está cubierta de naranja: la bienvenida nace de su mismo rectángulo y sigue de largo hasta llenar la pantalla.
      if (!reducido.current && !r.destino.startsWith("/mcp") && card.current) {
        const b = card.current.getBoundingClientRect();
        bienvenida.iniciar({ rect: { top: b.top, left: b.left, width: b.width, height: b.height }, nombre: r.nombre, empresa: r.empresa });
      }
      router.push(r.destino);
    });
  };

  const izq = lado === "izq";
  return (
    <div ref={card} className="relative h-[500px] w-full max-w-[660px] overflow-hidden rounded-[22px] border border-black/[.06] bg-white shadow-[0_30px_70px_-30px_rgba(28,25,23,.35)]">
      <div className={cn("absolute inset-0 flex", izq ? "justify-end" : "justify-start")}>
        <div ref={fCol} className="flex w-[60%] flex-col justify-center gap-2.5 px-6 py-6 sm:w-[56%] sm:px-9">
          <h1 className="text-[25px] font-bold leading-8 tracking-tight">{d.titulo}</h1>
          <p className="-mt-1 mb-1 text-[12.5px] text-ink-60">{d.sub}</p>
          <form ref={formRef} onSubmit={enviar} className="flex flex-col gap-2.5" noValidate>
            {next && <input type="hidden" name="next" value={next} />}
            <div className={cn("grid transition-[grid-template-rows] duration-500", modo === "crear" ? "grid-rows-[1fr]" : "grid-rows-[0fr]")}>
              <div className="overflow-hidden"><label className={etiqueta} htmlFor="lq-nombre">NOMBRE Y APELLIDO</label>
                <input id="lq-nombre" name="nombre" autoComplete="name" disabled={modo !== "crear"} tabIndex={modo === "crear" ? 0 : -1} className={cn(input, "mb-2.5")} placeholder="Seba Maza" /></div>
            </div>
            <div><label className={etiqueta} htmlFor="lq-email">EMAIL</label>
              <input id="lq-email" name="email" type="text" inputMode="email" spellCheck={false} autoCapitalize="none" required autoComplete="email" className={input} placeholder="vos@empresa.com" /></div>
            <div><label className={etiqueta} htmlFor="lq-pass">CONTRASEÑA</label>
              <input id="lq-pass" name="password" type="password" required autoComplete={modo === "crear" ? "new-password" : "current-password"} className={input} placeholder="Mínimo 8 caracteres" /></div>
            <p role={error ? "alert" : undefined} className={cn("min-h-[15px] text-[11px]", error ? "text-[#c0392b]" : "text-ink-40")}>{error ?? d.hint}</p>
            <button type="submit" disabled={pendiente} className="flex h-10 items-center justify-between rounded-[10px] bg-ink px-4 text-[13px] font-semibold text-white transition-transform active:scale-[.98] disabled:opacity-70">
              <span>{pendiente ? "Un momento…" : d.boton}</span><span aria-hidden>→</span>
            </button>
          </form>
          <p className="mt-1 text-center text-[11px] text-ink-40">{d.alt}
            </p>
          <button type="button" onClick={cambiar} className="mx-auto flex h-8 items-center gap-1.5 rounded-lg border border-line px-3.5 text-[12px] font-semibold text-ink outline-none transition-[background-color,color,border-color,transform] duration-200 hover:border-[#c2410c]/40 hover:bg-[#c2410c]/[.06] hover:text-[#c2410c] focus-visible:ring-2 focus-visible:ring-[#c2410c]/40 active:scale-[.96]">{d.cambiar}<span aria-hidden>→</span></button>
        </div>
      </div>

      <div ref={verde} style={{ clipPath: `inset(0 ${(1 - REPOSO) * 100}% 0 0)` }} className="absolute inset-0 bg-gradient-to-b from-[#fb923c] to-[#c2410c] text-white will-change-[clip-path]">
        <div ref={vCol} className={cn("absolute inset-y-0 flex w-[40%] flex-col p-6 pb-[118px] sm:w-[44%] sm:p-[30px] sm:pb-[118px]", izq ? "left-0" : "right-0")}>
          <div className="flex items-center gap-2 text-[15px] font-bold tracking-tight">
            <svg viewBox="0 0 136 136" className="size-[26px]" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M 108 32 A 54 54 0 1 0 108 104" stroke="currentColor" strokeWidth="22" /><path d="M 46 70 L 64 88 L 122 52" stroke="currentColor" strokeWidth="16" opacity=".75" /></svg>
            ContadurIA
          </div>
          <p className="mt-auto text-[26px] font-extrabold leading-[1.02] tracking-[-.03em] sm:text-[31px]" role="presentation">{d.verde[0]}<br />{d.verde[1]}</p>
          <p className="mt-2.5 max-w-[170px] text-xs opacity-80">{d.verdeSub}</p>
          <hr className="mt-5 border-0 bg-white/25 pt-px" />
        </div>
        <div ref={e1} aria-hidden className={cn("pointer-events-none absolute -bottom-[26px] size-[112px] rounded-full liq-esfera", izq ? "left-[46px]" : "right-[46px]")} />
        <div ref={e2} aria-hidden className={cn("pointer-events-none absolute -bottom-[22px] size-[74px] rounded-full liq-esfera", izq ? "left-[150px]" : "right-[150px]")} />
      </div>

      <div ref={ok} role="status" aria-live="polite" className="liq-ok pointer-events-none absolute inset-0 grid place-content-center justify-items-center gap-3 text-center text-white">
        <svg viewBox="0 0 52 52" width="76" height="76" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><circle cx="26" cy="26" r="23" opacity=".55" /><path d="M15 27l8 8 14-16" /></svg>
        <p className="text-[22px] font-extrabold tracking-tight">{d.ok}</p>
      </div>
      <canvas ref={cv} aria-hidden className="pointer-events-none absolute inset-0 size-full" />
    </div>
  );
}
