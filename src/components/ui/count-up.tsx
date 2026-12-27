"use client";
import { animate, useInView, useMotionValue, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";

type Props = { value: number; decimals?: number; prefix?: string; suffix?: string; className?: string };

export function CountUp({ value, decimals = 0, prefix = "", suffix = "", className }: Props) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const reduce = useReducedMotion();
  const mv = useMotionValue(reduce ? value : 0);
  const [text, setText] = useState(value);

  useEffect(() => mv.on("change", setText), [mv]);
  useEffect(() => {
    if (reduce) {
      mv.set(value); // sin animación, pero el número tiene que actualizarse igual
    } else if (inView) {
      const c = animate(mv, value, { duration: 1.6, ease: [0.16, 1, 0.3, 1] });
      return () => c.stop();
    }
  }, [inView, reduce, mv, value]);

  const out = text.toLocaleString("es-AR", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return (
    <span ref={ref} className={className} style={{ fontVariantNumeric: "tabular-nums" }}>
      {prefix}{out}{suffix}
    </span>
  );
}
