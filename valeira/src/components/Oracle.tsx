"use client";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useMemo, useRef, useState } from "react";
import { EMOTION_FR } from "@/engine/emotion";
import type { AnalyzedSignal, OracleReport } from "@/engine/types";
import { PLATFORM_LABEL } from "@/engine/types";
import Eye from "./Eye";
import Radar, { sentimentColor } from "./Radar";
import { blip, sweep } from "./sound";
import { CountUp, EMOTION_COLOR, EmotionWheel, Gauge, Momentum, PlatformBars } from "./viz";

const SUGGESTIONS = ["Intelligence artificielle", "Coupe du monde 2026", "GTA 6", "Taylor Swift", "Skincare", "Bitcoin", "Paris"];

const BOOT = [
  "Ouverture des canaux publics…",
  "Interrogation Reddit · Hacker News · réseaux sociaux",
  "Analyse lexicale · sentiment · 8 émotions Plutchik",
  "Fusion RRF multi-plateformes (k = 60)",
  "Regroupement des récits · sélection MMR",
  "Projection du momentum sur 5 jours",
];

export default function Oracle({ onMode }: { onMode: (m: OracleReport["mode"] | null) => void }) {
  const [q, setQ] = useState("");
  const [phase, setPhase] = useState<"idle" | "scanning" | "result">("idle");
  const [report, setReport] = useState<OracleReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [bootStep, setBootStep] = useState(0);
  const [hover, setHover] = useState<AnalyzedSignal | null>(null);
  const [selected, setSelected] = useState<AnalyzedSignal | null>(null);
  const [narrative, setNarrative] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "/" && document.activeElement?.tagName !== "INPUT" && document.activeElement?.tagName !== "TEXTAREA") {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);

  async function scan(query: string) {
    const term = query.trim();
    if (!term) return;
    setQ(term);
    setPhase("scanning");
    setError(null);
    setSelected(null);
    setNarrative(null);
    setBootStep(0);
    sweep();
    const ticker = setInterval(() => {
      setBootStep((s) => Math.min(BOOT.length, s + 1));
      blip(600 + Math.random() * 600, 0.04, "square", 0.02);
    }, 380);
    try {
      const [res] = await Promise.all([fetch(`/api/scan?q=${encodeURIComponent(term)}`), new Promise((r) => setTimeout(r, 2400))]);
      if (!res.ok) throw new Error((await res.json()).error ?? `Erreur ${res.status}`);
      const data: OracleReport = await res.json();
      setReport(data);
      onMode(data.mode);
      setPhase("result");
      blip(1320, 0.18, "sine", 0.05);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Le scan a échoué");
      setPhase("idle");
    } finally {
      clearInterval(ticker);
    }
  }

  const visible = useMemo(() => {
    if (!report) return [];
    if (!narrative) return report.signals;
    const n = report.narratives.find((x) => x.id === narrative);
    const ids = new Set(n?.signalIds);
    return report.signals.filter((s) => ids.has(s.id));
  }, [report, narrative]);

  const inspect = hover ?? selected ?? report?.signals[0] ?? null;

  const searchBar = (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        scan(q);
      }}
      className="group relative w-full max-w-2xl"
    >
      <div className="absolute -inset-px rounded-2xl bg-gradient-to-r from-cyan via-magenta to-cyan opacity-40 blur-sm transition group-focus-within:opacity-90" />
      <div className="relative flex items-center gap-3 rounded-2xl border border-cyan/30 bg-void/90 px-4 py-3 sm:px-5 sm:py-4">
        <span className="font-mono text-cyan">⌕</span>
        <input
          ref={inputRef}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Que veux-tu voir ?"
          aria-label="Sujet à scanner"
          className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-white/30 sm:text-lg"
          maxLength={80}
        />
        <kbd className="hidden rounded border border-white/15 px-1.5 font-mono text-[10px] text-white/40 sm:block">/</kbd>
        <button type="submit" className="shrink-0 rounded-xl bg-cyan px-3 py-2 font-mono sm:px-4 text-xs font-bold uppercase tracking-widest text-void shadow-[0_0_24px_#36f1ff] transition hover:bg-white disabled:opacity-40" disabled={!q.trim() || phase === "scanning"}>
          Scanner
        </button>
      </div>
    </form>
  );

  if (phase !== "result" || !report) {
    return (
      <section className="flex min-h-[calc(100vh-72px)] flex-col items-center justify-center gap-8 px-4 pb-16">
        <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 1 }}>
          <Eye state={phase === "scanning" ? "scanning" : "idle"} size={360} />
        </motion.div>
        {phase === "idle" ? (
          <>
            <div className="text-center">
              <h1 className="text-4xl font-black tracking-tight sm:text-6xl">
                <span className="holo">L&apos;Œil voit la vague</span>
                <br />
                <span className="text-white/90">avant qu&apos;elle arrive.</span>
              </h1>
              <p className="mx-auto mt-4 max-w-xl text-white/60">
                Tape n&apos;importe quel sujet. VALEIRA scanne les conversations publiques, lit les émotions, trouve les récits qui montent et prédit la suite.
              </p>
            </div>
            {searchBar}
            <div className="flex max-w-2xl flex-wrap justify-center gap-2">
              {SUGGESTIONS.map((s) => (
                <button key={s} onClick={() => scan(s)} className="rounded-full border border-white/10 px-3 py-1 font-mono text-xs text-white/60 transition hover:border-cyan hover:text-cyan">
                  {s}
                </button>
              ))}
            </div>
            {error && <p className="font-mono text-sm text-danger">⚠ {error}</p>}
          </>
        ) : (
          <div className="w-full max-w-md font-mono text-sm">
            <p className="mb-3 text-center text-magenta glow-magenta">CIBLE VERROUILLÉE : « {q} »</p>
            {BOOT.slice(0, bootStep).map((l, i) => (
              <motion.p key={l} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} className="text-cyan/80">
                <span className="text-lime">[{String(i + 1).padStart(2, "0")}]</span> {l} {i === bootStep - 1 ? <span className="blink">▌</span> : <span className="text-lime">OK</span>}
              </motion.p>
            ))}
          </div>
        )}
      </section>
    );
  }

  const trendBadge = { rising: ["EN ASCENSION", "#7cff6b", "↗"], peaking: ["AU SOMMET", "#ffd23d", "→"], cooling: ["EN REFROIDISSEMENT", "#4d7cff", "↘"] }[report.trend];

  return (
    <section className="mx-auto max-w-[1600px] px-4 pb-24 pt-4">
      <div className="mb-4 flex flex-col items-center gap-3 lg:flex-row lg:justify-between">
        <div>
          <p className="hud-label">Cible</p>
          <h2 className="text-3xl font-black tracking-tight glow-text">{report.query}</h2>
        </div>
        <div className="w-full lg:max-w-xl">{searchBar}</div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[300px_1fr_360px]">
        {/* LEFT */}
        <div className="space-y-4">
          <motion.div className="panel p-5" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }}>
            <p className="hud-label mb-2">Indice de hype</p>
            <Gauge value={report.hypeIndex} label="/ 100" color={report.hypeIndex > 66 ? "#ff3df2" : "#36f1ff"} />
            <div className="mt-2 flex items-center justify-center gap-2 font-mono text-xs" style={{ color: trendBadge[1] }}>
              <span className="text-lg">{trendBadge[2]}</span> {trendBadge[0]}
            </div>
          </motion.div>
          <motion.div className="panel p-5" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 }}>
            <p className="hud-label mb-2">Spectre émotionnel</p>
            <EmotionWheel emotions={report.emotions} />
          </motion.div>
          <motion.div className="panel p-5" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 }}>
            <p className="hud-label mb-3">Origine du signal</p>
            <PlatformBars share={report.platformShare} />
            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-white/5 pt-3 text-center">
              <div>
                <CountUp value={report.signals.length} className="text-2xl font-black" />
                <p className="hud-label">Signaux</p>
              </div>
              <div>
                <span className="text-2xl font-black" style={{ color: sentimentColor(report.sentiment) }}>
                  {report.sentiment > 0 ? "+" : ""}
                  {Math.round(report.sentiment * 100)}
                </span>
                <p className="hud-label">Humeur</p>
              </div>
            </div>
          </motion.div>
        </div>

        {/* CENTER (first on mobile: the radar is the show) */}
        <div className="order-first space-y-4 lg:order-none">
          <motion.div className="panel relative aspect-square max-h-[640px] w-full p-2 lg:aspect-auto lg:h-[560px]" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}>
            <div className="absolute left-4 top-3 z-10">
              <p className="hud-label">Radar tactique</p>
              <p className="font-mono text-[10px] text-white/40">centre = maintenant · taille = poids · couleur = humeur</p>
            </div>
            {narrative && (
              <button onClick={() => setNarrative(null)} className="absolute right-4 top-3 z-10 rounded border border-magenta/50 px-2 py-0.5 font-mono text-[10px] text-magenta">
                ✕ filtre récit
              </button>
            )}
            <Radar signals={visible} now={report.generatedAt} selected={selected?.id ?? null} onHover={setHover} onSelect={(s) => { setSelected(s); blip(990); }} />
          </motion.div>
          <motion.div className="panel p-5" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
            <div className="mb-2 flex items-center justify-between">
              <p className="hud-label">Momentum · 21 jours + 5 jours projetés</p>
            </div>
            <Momentum points={report.momentum} />
          </motion.div>
        </div>

        {/* RIGHT */}
        <div className="space-y-4">
          <motion.div className="panel p-5" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }}>
            <p className="hud-label mb-2 text-magenta">Prophétie</p>
            <p className="text-[15px] leading-relaxed text-white/90">{report.prophecy}</p>
          </motion.div>
          <motion.div className="panel p-5" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 }}>
            <p className="hud-label mb-3">Récits détectés</p>
            <div className="space-y-2">
              {report.narratives.map((n, i) => (
                <button
                  key={n.id}
                  onClick={() => setNarrative(narrative === n.id ? null : n.id)}
                  className={`w-full rounded-lg border p-3 text-left transition ${narrative === n.id ? "border-magenta bg-magenta/10" : "border-white/10 hover:border-cyan/50"}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-semibold">
                      <span className="mr-2 font-mono text-xs text-cyan">#{i + 1}</span>
                      {n.title}
                    </span>
                    <span className="font-mono text-xs text-white/60">{Math.round(n.weight * 100)}%</span>
                  </div>
                  <div className="mt-2 h-1 overflow-hidden rounded bg-white/5">
                    <motion.div className="h-full" style={{ background: EMOTION_COLOR[n.emotion] }} initial={{ width: 0 }} animate={{ width: `${Math.min(100, n.weight * 250)}%` }} transition={{ delay: 0.3 + i * 0.1 }} />
                  </div>
                  <p className="mt-1.5 font-mono text-[10px] text-white/50">
                    {EMOTION_FR[n.emotion]} · {n.signalIds.length} signaux · {n.platforms.map((p) => PLATFORM_LABEL[p]).join(", ")}
                  </p>
                </button>
              ))}
            </div>
          </motion.div>
          <AnimatePresence mode="wait">
            {inspect && (
              <motion.div key={inspect.id} className="panel p-5" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                <div className="mb-2 flex items-center justify-between">
                  <p className="hud-label">Signal · {PLATFORM_LABEL[inspect.platform]}</p>
                  <span className={`rounded px-1.5 font-mono text-[9px] ${inspect.live ? "bg-lime/20 text-lime" : "bg-white/10 text-white/50"}`}>{inspect.live ? "LIVE" : "SIMULÉ"}</span>
                </div>
                <p className="font-mono text-xs text-cyan">{inspect.author}</p>
                <p className="mt-1 text-sm leading-snug text-white/90">{inspect.text}</p>
                <div className="mt-3 grid grid-cols-4 gap-2 text-center font-mono text-[10px] text-white/50">
                  {(["views", "likes", "comments", "shares"] as const).map((k) => (
                    <div key={k}>
                      <div className="text-sm font-bold text-white">{Intl.NumberFormat("fr-FR", { notation: "compact" }).format(inspect.metrics[k])}</div>
                      {{ views: "vues", likes: "likes", comments: "comm.", shares: "partages" }[k]}
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5 font-mono text-[10px]">
                  <span className="rounded border border-white/10 px-1.5" style={{ color: sentimentColor(inspect.sentiment.score) }}>humeur {Math.round(inspect.sentiment.score * 100)}</span>
                  <span className="rounded border border-white/10 px-1.5" style={{ color: EMOTION_COLOR[inspect.emotion.primary] }}>{EMOTION_FR[inspect.emotion.primary]}</span>
                  <span className="rounded border border-white/10 px-1.5 text-magenta">viralité {Math.round(inspect.virality * 100)}</span>
                  <span className="rounded border border-white/10 px-1.5 text-cyan">poids {Math.round(inspect.score * 100)}</span>
                </div>
                {inspect.url && (
                  <a href={inspect.url} target="_blank" rel="noreferrer" className="mt-3 inline-block font-mono text-[11px] text-cyan underline-offset-2 hover:underline">
                    Ouvrir la source ↗
                  </a>
                )}
              </motion.div>
            )}
          </AnimatePresence>
          <div className="panel p-3 font-mono text-[10px] text-white/50">
            <p className="hud-label mb-1">Canaux</p>
            {report.sources.map((s) => (
              <p key={s.name}>
                <span className={s.ok ? "text-lime" : "text-danger"}>●</span> {s.name} — {s.ok ? `${s.count} signaux` : "hors ligne"}
              </p>
            ))}
          </div>
        </div>
      </div>

      {/* ticker */}
      <div className="fixed inset-x-0 bottom-0 z-40 overflow-hidden border-t border-cyan/20 bg-void/90 py-2 backdrop-blur">
        <div className="marquee font-mono text-xs">
          {[...report.signals.slice(0, 18), ...report.signals.slice(0, 18)].map((s, i) => (
            <button key={i} onClick={() => setSelected(s)} className="flex shrink-0 items-center gap-2 text-white/70 hover:text-white">
              <span style={{ color: sentimentColor(s.sentiment.score) }}>◆</span>
              <span className="text-cyan">{PLATFORM_LABEL[s.platform]}</span>
              <span className="max-w-[340px] truncate">{s.text}</span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
