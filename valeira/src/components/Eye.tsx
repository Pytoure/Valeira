"use client";
import { useEffect, useRef } from "react";
import { useCanvas } from "./useCanvas";

export type EyeState = "idle" | "scanning" | "locked";

/** The Oracle's eye: rotating tick rings, fibrous iris, pupil that tracks the cursor. */
export default function Eye({ state = "idle", size = 380 }: { state?: EyeState; size?: number }) {
  const mouse = useRef({ x: 0, y: 0 });
  const pupil = useRef(0.32);
  useEffect(() => {
    const m = (e: MouseEvent) => {
      mouse.current.x = (e.clientX / window.innerWidth - 0.5) * 2;
      mouse.current.y = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener("mousemove", m);
    return () => window.removeEventListener("mousemove", m);
  }, []);

  const ref = useCanvas((ctx, w, h, t) => {
    const cx = w / 2;
    const cy = h / 2;
    const R = Math.min(w, h) / 2 - 6;
    if (R < 20) return; // hidden or not laid out yet
    const scan = state === "scanning";
    const target = state === "scanning" ? 0.12 + Math.sin(t * 9) * 0.03 : state === "locked" ? 0.22 : 0.32;
    pupil.current += (target - pupil.current) * 0.08;

    // outer tick rings
    const rings = [
      { r: R, n: 120, len: 6, speed: 0.08, color: "rgba(54,241,255,0.55)" },
      { r: R * 0.9, n: 60, len: 10, speed: -0.15, color: "rgba(255,61,242,0.45)" },
      { r: R * 0.8, n: 180, len: 3, speed: scan ? 1.2 : 0.25, color: "rgba(54,241,255,0.35)" },
    ];
    for (const ring of rings) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t * ring.speed);
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = 1;
      for (let i = 0; i < ring.n; i++) {
        const a = (i / ring.n) * Math.PI * 2;
        const l = i % 10 === 0 ? ring.len * 2 : ring.len;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * ring.r, Math.sin(a) * ring.r);
        ctx.lineTo(Math.cos(a) * (ring.r - l), Math.sin(a) * (ring.r - l));
        ctx.stroke();
      }
      ctx.restore();
    }
    // arc segments
    ctx.save();
    ctx.translate(cx, cy);
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      ctx.strokeStyle = i === 1 ? "rgba(255,61,242,0.8)" : "rgba(54,241,255,0.8)";
      ctx.beginPath();
      const s = t * (0.4 + i * 0.3) * (i % 2 ? -1 : 1) + i * 2;
      ctx.arc(0, 0, R * (0.72 - i * 0.03), s, s + 0.6 + i * 0.2);
      ctx.stroke();
    }
    ctx.restore();

    // iris
    const ox = mouse.current.x * R * 0.06;
    const oy = mouse.current.y * R * 0.06;
    const ir = R * 0.58;
    const g = ctx.createRadialGradient(cx + ox, cy + oy, ir * 0.1, cx + ox, cy + oy, ir);
    g.addColorStop(0, "rgba(255,61,242,0.9)");
    g.addColorStop(0.35, "rgba(54,241,255,0.75)");
    g.addColorStop(0.8, "rgba(10,60,90,0.55)");
    g.addColorStop(1, "rgba(3,5,11,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx + ox, cy + oy, ir, 0, Math.PI * 2);
    ctx.fill();
    // fibers
    ctx.save();
    ctx.translate(cx + ox, cy + oy);
    ctx.rotate(t * (scan ? 0.9 : 0.05));
    for (let i = 0; i < 140; i++) {
      const a = (i / 140) * Math.PI * 2;
      const wob = Math.sin(i * 12.9898 + t * 2) * 0.08;
      ctx.strokeStyle = i % 3 ? "rgba(54,241,255,0.22)" : "rgba(255,61,242,0.25)";
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * ir * (pupil.current + 0.05), Math.sin(a) * ir * (pupil.current + 0.05));
      ctx.lineTo(Math.cos(a + wob) * ir * 0.95, Math.sin(a + wob) * ir * 0.95);
      ctx.stroke();
    }
    ctx.restore();
    // pupil
    ctx.fillStyle = "#020308";
    ctx.shadowColor = scan ? "rgba(255,61,242,0.9)" : "rgba(54,241,255,0.8)";
    ctx.shadowBlur = 30;
    ctx.beginPath();
    ctx.arc(cx + ox * 1.4, cy + oy * 1.4, ir * pupil.current, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    // specular
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.beginPath();
    ctx.arc(cx + ox * 1.4 - ir * 0.12, cy + oy * 1.4 - ir * 0.12, ir * 0.05, 0, Math.PI * 2);
    ctx.fill();

    // scanning sweep line
    if (scan) {
      const y = cy + Math.sin(t * 3) * R * 0.8;
      const lg = ctx.createLinearGradient(0, y - 20, 0, y + 20);
      lg.addColorStop(0, "rgba(255,61,242,0)");
      lg.addColorStop(0.5, "rgba(255,61,242,0.5)");
      lg.addColorStop(1, "rgba(255,61,242,0)");
      ctx.fillStyle = lg;
      ctx.fillRect(cx - R, y - 20, R * 2, 40);
    }
  }, [state]);

  return <canvas ref={ref} style={{ width: size, height: size, maxWidth: "80vw", maxHeight: "80vw" }} aria-hidden />;
}
