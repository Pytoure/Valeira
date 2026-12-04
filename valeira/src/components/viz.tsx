"use client";
import { animate, motion, useMotionValue, useTransform } from "framer-motion";
import { useEffect } from "react";
import type { EmotionName, MomentumPoint, Platform } from "@/engine/types";
import { PLATFORM_LABEL } from "@/engine/types";
import { EMOTIONS, EMOTION_FR } from "@/engine/emotion";

export const EMOTION_COLOR: Record<EmotionName, string> = {
  joy: "#ffd23d", trust: "#7cff6b", fear: "#3dffb0", surprise: "#36f1ff",
  sadness: "#4d7cff", disgust: "#b84dff", anger: "#ff4d6d", anticipation: "#ff8a3d",
};

export function CountUp({ value, decimals = 0, className = "" }: { value: number; decimals?: number; className?: string }) {
  const mv = useMotionValue(0);
  const txt = useTransform(mv, (v) => v.toLocaleString("fr-FR", { maximumFractionDigits: decimals, minimumFractionDigits: decimals }));
  useEffect(() => {
    const c = animate(mv, value, { duration: 1.4, ease: [0.16, 1, 0.3, 1] });
    return c.stop;
  }, [value, mv]);
  return <motion.span className={className}>{txt}</motion.span>;
}

/** 270° arc gauge. */
export function Gauge({ value, label, color = "#36f1ff" }: { value: number; label: string; color?: string }) {
  const r = 70;
  const c = 2 * Math.PI * r;
  const arc = c * 0.75;
  return (
    <div className="relative mx-auto h-[180px] w-[180px]">
      <svg viewBox="0 0 180 180" className="h-full w-full -rotate-[225deg]">
        <circle cx="90" cy="90" r={r} fill="none" stroke="rgba(54,241,255,.12)" strokeWidth="10" strokeDasharray={`${arc} ${c}`} strokeLinecap="round" />
        <motion.circle
          cx="90" cy="90" r={r} fill="none" stroke={color} strokeWidth="10" strokeLinecap="round"
          strokeDasharray={`${arc} ${c}`}
          initial={{ strokeDashoffset: arc }}
          animate={{ strokeDashoffset: arc * (1 - value / 100) }}
          transition={{ duration: 1.6, ease: [0.16, 1, 0.3, 1] }}
          style={{ filter: `drop-shadow(0 0 8px ${color})` }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <CountUp value={value} className="text-5xl font-black tabular-nums glow-text" />
        <span className="hud-label mt-1">{label}</span>
      </div>
    </div>
  );
}

/** Plutchik flower: one petal per emotion, length = intensity. */
export function EmotionWheel({ emotions }: { emotions: Record<EmotionName, number> }) {
  const cx = 100;
  const cy = 100;
  return (
    <svg viewBox="-20 -6 240 212" className="mx-auto h-[212px] w-[240px]" role="img" aria-label="Spectre émotionnel">
      {[0.33, 0.66, 1].map((k) => (
        <circle key={k} cx={cx} cy={cy} r={80 * k} fill="none" stroke="rgba(54,241,255,.1)" />
      ))}
      {EMOTIONS.map((e, i) => {
        const a = (i / EMOTIONS.length) * Math.PI * 2 - Math.PI / 2;
        const len = 12 + emotions[e] * 68;
        const w = 0.28;
        const p1 = [cx + Math.cos(a - w) * len * 0.45, cy + Math.sin(a - w) * len * 0.45];
        const tip = [cx + Math.cos(a) * len, cy + Math.sin(a) * len];
        const p2 = [cx + Math.cos(a + w) * len * 0.45, cy + Math.sin(a + w) * len * 0.45];
        const lx = cx + Math.cos(a) * 92;
        const ly = cy + Math.sin(a) * 92;
        return (
          <g key={e}>
            <motion.path
              d={`M${cx},${cy} Q${p1[0]},${p1[1]} ${tip[0]},${tip[1]} Q${p2[0]},${p2[1]} ${cx},${cy}`}
              fill={EMOTION_COLOR[e]}
              fillOpacity={0.35 + emotions[e] * 0.45}
              stroke={EMOTION_COLOR[e]}
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 0.2 + i * 0.06, type: "spring", stiffness: 120 }}
              style={{ transformOrigin: `${cx}px ${cy}px`, filter: `drop-shadow(0 0 4px ${EMOTION_COLOR[e]})` }}
            />
            <text x={lx} y={ly} textAnchor="middle" dominantBaseline="middle" fontSize="7.5" fill="rgba(216,246,255,.75)" fontFamily="ui-monospace,monospace">
              {EMOTION_FR[e].toUpperCase()}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** Volume over 21 days + dashed forecast. */
export function Momentum({ points }: { points: MomentumPoint[] }) {
  const W = 560;
  const H = 120;
  const max = Math.max(...points.map((p) => p.volume), 1);
  const x = (i: number) => (i / (points.length - 1)) * W;
  const y = (v: number) => H - 8 - (v / max) * (H - 20);
  const past = points.filter((p) => !p.forecast);
  const fcIdx = past.length - 1;
  const line = past.map((p, i) => `${i ? "L" : "M"}${x(i)},${y(p.volume)}`).join(" ");
  const area = `${line} L${x(fcIdx)},${H} L0,${H} Z`;
  const fc = points.slice(fcIdx).map((p, i) => `${i ? "L" : "M"}${x(fcIdx + i)},${y(p.volume)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-[120px] w-full" preserveAspectRatio="none" role="img" aria-label="Momentum et prévision">
      <defs>
        <linearGradient id="mg" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#36f1ff" stopOpacity=".45" />
          <stop offset="1" stopColor="#36f1ff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect x={x(fcIdx)} y="0" width={W - x(fcIdx)} height={H} fill="rgba(255,61,242,.06)" />
      <text x={x(fcIdx) + 6} y="12" fontSize="9" fill="#ff3df2" fontFamily="ui-monospace,monospace">PRÉVISION</text>
      <motion.path d={area} fill="url(#mg)" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 1 }} />
      <motion.path d={line} fill="none" stroke="#36f1ff" strokeWidth="2" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.6 }} vectorEffect="non-scaling-stroke" />
      <motion.path d={fc} fill="none" stroke="#ff3df2" strokeWidth="2" strokeDasharray="5 5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 1.4, duration: 0.8 }} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function PlatformBars({ share }: { share: Record<Platform, number> }) {
  const entries = (Object.entries(share) as [Platform, number][]).sort((a, b) => b[1] - a[1]);
  return (
    <div className="space-y-2">
      {entries.map(([p, v], i) => (
        <div key={p} className="flex items-center gap-3 text-xs">
          <span className="w-24 shrink-0 font-mono text-[11px] text-white/70">{PLATFORM_LABEL[p]}</span>
          <div className="h-1.5 flex-1 overflow-hidden rounded bg-white/5">
            <motion.div className="h-full rounded bg-gradient-to-r from-cyan to-magenta" initial={{ width: 0 }} animate={{ width: `${v * 100}%` }} transition={{ delay: i * 0.08, duration: 0.9 }} />
          </div>
          <span className="w-9 text-right font-mono tabular-nums text-white/60">{Math.round(v * 100)}%</span>
        </div>
      ))}
    </div>
  );
}

/** Hexagonal skill radar for the aura axes. */
export function HexRadar({ axes, color }: { axes: { label: string; value: number }[]; color: string }) {
  const cx = 110;
  const cy = 110;
  const R = 78;
  const pt = (i: number, v: number) => {
    const a = (i / axes.length) * Math.PI * 2 - Math.PI / 2;
    return [cx + Math.cos(a) * R * v, cy + Math.sin(a) * R * v];
  };
  const poly = axes.map((ax, i) => pt(i, Math.max(0.06, ax.value)).join(",")).join(" ");
  return (
    <svg viewBox="-40 -6 300 232" className="mx-auto h-[232px] w-[300px] max-w-full" role="img" aria-label="Axes de l'aura">
      {[0.25, 0.5, 0.75, 1].map((k) => (
        <polygon key={k} points={axes.map((_, i) => pt(i, k).join(",")).join(" ")} fill="none" stroke="rgba(255,255,255,.1)" />
      ))}
      <motion.polygon
        points={poly}
        fill={color}
        fillOpacity={0.25}
        stroke={color}
        strokeWidth={2}
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ type: "spring", stiffness: 90, damping: 12 }}
        style={{ transformOrigin: `${cx}px ${cy}px`, filter: `drop-shadow(0 0 8px ${color})` }}
      />
      {axes.map((ax, i) => {
        const [lx, ly] = pt(i, 1.24);
        return (
          <text key={ax.label} x={lx} y={ly} textAnchor="middle" dominantBaseline="middle" fontSize="9" fill="rgba(255,255,255,.8)" fontFamily="ui-monospace,monospace">
            {ax.label.toUpperCase()} {Math.round(ax.value * 100)}
          </text>
        );
      })}
    </svg>
  );
}

const DAYS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
export function Heatmap({ heat }: { heat: number[][] }) {
  return (
    <div className="space-y-[3px]">
      {heat.map((row, d) => (
        <div key={d} className="flex items-center gap-[3px]">
          <span className="w-8 font-mono text-[9px] text-white/50">{DAYS[d]}</span>
          {row.map((v, h) => (
            <div
              key={h}
              title={`${DAYS[d]} ${h}h — ${Math.round(v * 100)}%`}
              className="h-3 flex-1 rounded-[2px]"
              style={{ background: v ? `rgba(255,61,242,${0.12 + v * 0.88})` : "rgba(255,255,255,.04)", boxShadow: v > 0.8 ? "0 0 8px #ff3df2" : undefined }}
            />
          ))}
        </div>
      ))}
      <div className="flex justify-between pl-9 font-mono text-[9px] text-white/40">
        <span>0h</span><span>6h</span><span>12h</span><span>18h</span><span>23h</span>
      </div>
    </div>
  );
}
