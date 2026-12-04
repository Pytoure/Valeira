"use client";
import { useMemo, useRef } from "react";
import type { AnalyzedSignal, Platform } from "@/engine/types";
import { PLATFORMS, PLATFORM_LABEL } from "@/engine/types";
import { useCanvas } from "./useCanvas";

const DAY = 86_400_000;
const WINDOW_DAYS = 21;

export function sentimentColor(s: number, a = 1) {
  if (s > 0.12) return `rgba(124,255,107,${a})`;
  if (s < -0.12) return `rgba(255,77,109,${a})`;
  return `rgba(54,241,255,${a})`;
}

interface Blip { s: AnalyzedSignal; angle: number; r: number; size: number }

/**
 * Tactical radar. Sector = platform, distance from center = age (center = now),
 * size = fused score, color = sentiment. The beam "reveals" blips as it sweeps.
 */
export default function Radar({
  signals, now, selected, onHover, onSelect,
}: {
  signals: AnalyzedSignal[];
  now: number;
  selected: string | null;
  onHover: (s: AnalyzedSignal | null) => void;
  onSelect: (s: AnalyzedSignal) => void;
}) {
  const blips = useMemo<Blip[]>(() => {
    return signals.map((s) => {
      const p = PLATFORMS.indexOf(s.platform);
      const sector = (Math.PI * 2) / PLATFORMS.length;
      // stable jitter inside the sector from the id
      let hsh = 0;
      for (const ch of s.id) hsh = (hsh * 31 + ch.charCodeAt(0)) | 0;
      const jitter = ((Math.abs(hsh) % 1000) / 1000) * 0.8 + 0.1;
      const age = Math.min(1, Math.max(0, (now - s.ts) / (WINDOW_DAYS * DAY)));
      return { s, angle: -Math.PI / 2 + sector * (p + jitter), r: 0.08 + Math.sqrt(age) * 0.9, size: 2 + s.score * 7 };
    });
  }, [signals, now]);

  const hoverRef = useRef<string | null>(null);
  const geom = useRef({ cx: 0, cy: 0, R: 1 });

  const ref = useCanvas((ctx, w, h, t) => {
    const cx = w / 2;
    const cy = h / 2;
    const R = Math.min(w, h) / 2 - 28;
    if (R < 20) return;
    geom.current = { cx, cy, R };
    // rings
    ctx.strokeStyle = "rgba(54,241,255,0.14)";
    ctx.lineWidth = 1;
    ctx.font = "9px ui-monospace, monospace";
    ctx.fillStyle = "rgba(54,241,255,0.45)";
    ([["24h", 1], ["5j", 5], ["12j", 12], ["21j", 21]] as const).forEach(([lbl, d]) => {
      const rr = R * (0.08 + Math.sqrt(d / WINDOW_DAYS) * 0.9);
      ctx.beginPath();
      ctx.arc(cx, cy, rr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillText(lbl, cx + 4, cy - rr + 11);
    });
    // sectors
    const sector = (Math.PI * 2) / PLATFORMS.length;
    PLATFORMS.forEach((p: Platform, i) => {
      const a = -Math.PI / 2 + sector * i;
      ctx.strokeStyle = "rgba(54,241,255,0.12)";
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
      ctx.stroke();
      const la = a + sector / 2;
      ctx.fillStyle = "rgba(216,246,255,0.7)";
      ctx.textAlign = "center";
      ctx.fillText(PLATFORM_LABEL[p].toUpperCase(), cx + Math.cos(la) * (R + 16), cy + Math.sin(la) * (R + 16) + 3);
    });
    ctx.textAlign = "left";
    // beam
    const beam = (t * 1.1) % (Math.PI * 2);
    const grad = ctx.createConicGradient ? ctx.createConicGradient(beam, cx, cy) : null;
    if (grad) {
      grad.addColorStop(0, "rgba(54,241,255,0.0)");
      grad.addColorStop(0.85, "rgba(54,241,255,0.0)");
      grad.addColorStop(1, "rgba(54,241,255,0.28)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = "rgba(54,241,255,0.9)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(beam) * R, cy + Math.sin(beam) * R);
    ctx.stroke();
    // blips
    for (const b of blips) {
      let d = beam - (b.angle < 0 ? b.angle + Math.PI * 2 : b.angle);
      if (d < 0) d += Math.PI * 2;
      const fade = Math.max(0.25, 1 - d / (Math.PI * 1.6));
      const x = cx + Math.cos(b.angle) * b.r * R;
      const y = cy + Math.sin(b.angle) * b.r * R;
      const isSel = selected === b.s.id || hoverRef.current === b.s.id;
      ctx.fillStyle = sentimentColor(b.s.sentiment.score, fade);
      ctx.shadowColor = sentimentColor(b.s.sentiment.score, 1);
      ctx.shadowBlur = isSel ? 22 : 10 * fade;
      ctx.beginPath();
      ctx.arc(x, y, isSel ? b.size + 3 : b.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      if (b.s.virality > 0.55) {
        ctx.strokeStyle = `rgba(255,61,242,${0.6 * fade})`;
        ctx.beginPath();
        ctx.arc(x, y, b.size + 4 + ((t * 8) % 8), 0, Math.PI * 2);
        ctx.stroke();
      }
      if (isSel) {
        ctx.strokeStyle = "rgba(255,255,255,0.9)";
        ctx.lineWidth = 1;
        ctx.strokeRect(x - b.size - 7, y - b.size - 7, (b.size + 7) * 2, (b.size + 7) * 2);
      }
    }
    // center
    ctx.fillStyle = "rgba(255,61,242,0.9)";
    ctx.beginPath();
    ctx.arc(cx, cy, 3, 0, Math.PI * 2);
    ctx.fill();
  }, [blips, selected]);

  const pick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const { cx, cy, R } = geom.current;
    let best: Blip | null = null;
    let bd = 14;
    for (const b of blips) {
      const d = Math.hypot(cx + Math.cos(b.angle) * b.r * R - mx, cy + Math.sin(b.angle) * b.r * R - my);
      if (d < bd) {
        bd = d;
        best = b;
      }
    }
    return best?.s ?? null;
  };

  return (
    <canvas
      ref={ref}
      className="h-full w-full cursor-crosshair"
      role="img"
      aria-label="Radar des signaux par plateforme et par âge"
      onMouseMove={(e) => {
        const s = pick(e);
        hoverRef.current = s?.id ?? null;
        onHover(s);
      }}
      onMouseLeave={() => {
        hoverRef.current = null;
        onHover(null);
      }}
      onClick={(e) => {
        const s = pick(e);
        if (s) onSelect(s);
      }}
    />
  );
}
