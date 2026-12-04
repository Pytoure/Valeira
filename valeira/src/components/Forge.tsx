"use client";
import { motion } from "framer-motion";
import { useDeferredValue, useMemo, useState } from "react";
import { analyzeHook } from "@/engine/hooks";
import { EMOTIONS, EMOTION_FR } from "@/engine/emotion";
import { blip } from "./sound";
import { EMOTION_COLOR } from "./viz";

const GRADE_COLOR: Record<string, string> = { S: "#ff3df2", A: "#7cff6b", B: "#36f1ff", C: "#ffd23d", D: "#ff4d6d" };

export default function Forge() {
  const [draft, setDraft] = useState("j'ai lancé ma marque de vêtements avec 200 euros");
  const deferred = useDeferredValue(draft);
  const r = useMemo(() => analyzeHook(deferred), [deferred]);
  const color = GRADE_COLOR[r.grade];
  const circ = 2 * Math.PI * 54;
  const fmt = (n: number) => Intl.NumberFormat("fr-FR", { notation: "compact" }).format(n);

  return (
    <section className="mx-auto max-w-[1300px] px-4 pb-16 pt-6">
      <h2 className="text-4xl font-black tracking-tight">
        <span className="holo">FORGE</span>
      </h2>
      <p className="mt-2 max-w-2xl text-white/60">Écris ton hook. Le score bouge à chaque lettre. Vise le rang S, puis pique une variante.</p>

      <div className="mt-6 grid gap-4 lg:grid-cols-[1fr_360px]">
        <div className="space-y-4">
          <div className="panel p-1">
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              rows={6}
              aria-label="Brouillon de post"
              className="w-full resize-none rounded-xl bg-transparent p-5 text-xl leading-relaxed outline-none"
              placeholder="Écris la première ligne de ton prochain post…"
            />
            <div className="flex justify-between border-t border-white/5 px-5 py-2 font-mono text-[10px] text-white/40">
              <span>{draft.trim().split(/\s+/).filter(Boolean).length} mots</span>
              <span>1re ligne : {r.firstLine.split(/\s+/).filter(Boolean).length} mots</span>
            </div>
          </div>
          <div className="panel p-5">
            <p className="hud-label mb-3">Checklist de l&apos;algorithme</p>
            <ul className="grid gap-2 sm:grid-cols-2">
              {r.checks.map((c) => (
                <motion.li key={c.id} layout className={`rounded-lg border p-3 text-sm ${c.ok ? "border-lime/40 bg-lime/5" : "border-white/10"}`}>
                  <div className="flex items-center gap-2 font-semibold">
                    <span className={c.ok ? "text-lime" : "text-white/30"}>{c.ok ? "◉" : "○"}</span>
                    {c.label}
                    <span className="ml-auto font-mono text-[10px] text-white/40">+{c.weight}</span>
                  </div>
                  {!c.ok && <p className="mt-1 pl-5 text-xs text-white/55">{c.tip}</p>}
                </motion.li>
              ))}
            </ul>
          </div>
          <div className="panel p-5">
            <p className="hud-label mb-3">Variantes générées · clique pour essayer</p>
            <div className="space-y-2">
              {r.variants.map((v) => {
                const s = analyzeHook(v);
                return (
                  <button key={v} onClick={() => { setDraft(v); blip(1100); }} className="flex w-full items-center gap-3 rounded-lg border border-white/10 p-3 text-left text-sm transition hover:border-magenta">
                    <span className="w-6 font-mono font-bold" style={{ color: GRADE_COLOR[s.grade] }}>{s.grade}</span>
                    <span className="flex-1 text-white/85">{v}</span>
                    <span className="font-mono text-[10px] text-white/40">{s.score}</span>
                  </button>
                );
              })}
              {!r.variants.length && <p className="text-sm text-white/40">Écris quelque chose pour générer des variantes.</p>}
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div className="panel p-6 text-center">
            <p className="hud-label">Puissance du hook</p>
            <div className="relative mx-auto my-3 h-40 w-40">
              <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
                <circle cx="60" cy="60" r="54" fill="none" stroke="rgba(255,255,255,.08)" strokeWidth="8" />
                <motion.circle cx="60" cy="60" r="54" fill="none" stroke={color} strokeWidth="8" strokeLinecap="round" strokeDasharray={circ} animate={{ strokeDashoffset: circ * (1 - r.score / 100), stroke: color }} transition={{ type: "spring", stiffness: 80, damping: 15 }} style={{ filter: `drop-shadow(0 0 10px ${color})` }} />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <motion.span key={r.grade} initial={{ scale: 1.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="text-6xl font-black" style={{ color, textShadow: `0 0 30px ${color}` }}>
                  {r.grade}
                </motion.span>
                <span className="font-mono text-xs text-white/60">{r.score}/100</span>
              </div>
            </div>
            <p className="hud-label mt-2">Portée estimée</p>
            <p className="text-2xl font-black tabular-nums">
              {fmt(r.reach.low)} – {fmt(r.reach.high)} <span className="text-sm font-normal text-white/50">vues</span>
            </p>
            <p className="mt-1 font-mono text-[10px] text-white/40">pour un compte de ~10k abonnés · estimation, pas une promesse</p>
          </div>
          <div className="panel p-5">
            <p className="hud-label mb-3">Charge émotionnelle</p>
            <div className="space-y-1.5">
              {EMOTIONS.map((e) => (
                <div key={e} className="flex items-center gap-2 text-xs">
                  <span className="w-24 font-mono text-[10px] text-white/60">{EMOTION_FR[e]}</span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded bg-white/5">
                    <motion.div className="h-full rounded" style={{ background: EMOTION_COLOR[e] }} animate={{ width: `${r.emotion.scores[e] * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-3 font-mono text-[10px] text-white/50">
              Intensité {Math.round(r.emotion.intensity * 100)} · humeur {r.sentiment.label === "positive" ? "positive" : r.sentiment.label === "negative" ? "négative" : "neutre"}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
