"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./ErrorGraph.module.css";

export type GraphPoint = { label: string; value: number };

/** Mistakes per 100 words, one point per corrected entry. Lower is better. */
export default function ErrorGraph({ points, wide = false, calm = false }: { points: GraphPoint[]; wide?: boolean; calm?: boolean }) {
  // Draw at the real width so text stays one size however wide the box is.
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(wide ? 640 : 400);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(280, Math.round(el.clientWidth))));
    ro.observe(el);
    setW(Math.max(280, Math.round(el.clientWidth)));
    return () => ro.disconnect();
  }, [points.length]);
  if (points.length === 0) {
    return (
      <div className={styles.empty}>
        <p>Sobald du etwas korrigieren lässt, siehst du hier, wie deine Fehler weniger werden.</p>
      </div>
    );
  }

  const W = w;
  const H = wide ? 230 : 260;
  const left = 32;
  const right = W - 4;
  const top = 34;
  const base = H - 40;
  const max = Math.max(20, Math.ceil(Math.max(...points.map((p) => p.value)) / 10) * 10);
  const y = (v: number) => base - ((base - top) * v) / max;
  const n = points.length;
  const x = (i: number) => (n === 1 ? (left + right) / 2 : left + 40 + (i * (right - left - 80)) / (n - 1));
  const pts = points.map((p, i) => ({ ...p, x: x(i), y: y(p.value) }));
  const last = pts[pts.length - 1];
  const first = pts[0];
  const line = pts.map((p) => `${p.x},${p.y}`).join(" ");
  const area = `${pts.map((p) => `${p.x},${p.y}`).join(" ")} ${last.x},${base} ${first.x},${base}`;
  const ticks = [0, 1, 2].map((i) => (max * i) / 2);
  const fmt = (v: number) => v.toFixed(1).replace(".", ",");
  const change = n > 1 && first.value > 0 ? Math.round(((last.value - first.value) / first.value) * 100) : null;

  return (
    <div ref={box} style={{ width: "100%" }}>
    <svg
      className={styles.svg}
      viewBox={`0 0 ${W} ${H}`}
      width={W}
      height={H}
      role="img"
      aria-label={`Fehler pro 100 Wörter: zuletzt ${fmt(last.value)}`}
    >
      {ticks.map((t) => (
        <g key={t}>
          <line x1={left} x2={right} y1={y(t)} y2={y(t)} className={t === 0 ? styles.base : styles.grid} />
          <text x={left - 8} y={y(t) + 4} textAnchor="end" className={styles.axis}>
            {Math.round(t)}
          </text>
        </g>
      ))}
      {n > 1 && <polygon points={area} className={styles.area} />}
      {n > 1 && <polyline points={line} className={styles.line} fill="none" />}
      {pts.map((p, i) => {
        const isLast = i === pts.length - 1;
        return (
          <g key={p.label + i}>
            <circle cx={p.x} cy={p.y} r={isLast ? 7 : 4} className={isLast ? styles.dotLast : styles.dot} />
            {(isLast || !calm) && <text x={p.x} y={p.y - (isLast ? 18 : 12)} textAnchor="middle" className={isLast ? styles.valLast : styles.val}>
              {fmt(p.value)}
            </text>}
            <text x={p.x} y={base + 22} textAnchor="middle" className={styles.axis}>
              {p.label}
            </text>
          </g>
        );
      })}
      {change !== null && !calm && (
        <text x={right - 4} y={12} textAnchor="end" className={styles.change}>
          {change <= 0 ? "↓" : "↑"} {Math.abs(change)} % seit dem Anfang
        </text>
      )}
    </svg>
    </div>
  );
}
