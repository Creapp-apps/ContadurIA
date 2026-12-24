import { ACCENT, ACCENT_DARK, ARCO, BASE, ESCALA, GLIFOS, INK, TILDE } from "./glifos";

// Símbolo: C + tilde. Estático, para sidebar, login y favicon.
export function LogoMark({ size = 28, dark = false, className }: { size?: number; dark?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 136 136" width={size} height={size} role="img" aria-label="ContadurIA" className={className}>
      <path d={ARCO} fill="none" stroke={dark ? "#fff" : INK} strokeWidth={22} strokeLinecap="round" />
      <path d={TILDE} fill="none" stroke={dark ? ACCENT_DARK : ACCENT} strokeWidth={16} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// Logo completo (símbolo + nombre), igual al del pack.
export function Logo({ width = 180, dark = false, className }: { width?: number; dark?: boolean; className?: string }) {
  const ink = dark ? "#fff" : INK, accent = dark ? ACCENT_DARK : ACCENT;
  return (
    <svg viewBox="0 0 699 136" width={width} role="img" aria-label="ContadurIA" className={className}>
      <path d={ARCO} fill="none" stroke={ink} strokeWidth={22} strokeLinecap="round" />
      <path d={TILDE} fill="none" stroke={accent} strokeWidth={16} strokeLinecap="round" strokeLinejoin="round" />
      {GLIFOS.map((g, i) => <path key={i} fill={g.ia ? accent : ink} transform={`translate(${g.x} ${BASE}) scale(${ESCALA} ${-ESCALA})`} d={g.d} />)}
    </svg>
  );
}
