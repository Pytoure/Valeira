"use client";
import { AnimatePresence, motion } from "framer-motion";
import { useEffect, useState } from "react";
import type { OracleReport } from "@/engine/types";
import Forge from "./Forge";
import Mirror from "./Mirror";
import Oracle from "./Oracle";
import { blip, setSound } from "./sound";

type Mode = "oracle" | "mirror" | "forge";
const MODES: { id: Mode; label: string; sub: string; key: string }[] = [
  { id: "oracle", label: "Oracle", sub: "Radar des tendances", key: "1" },
  { id: "mirror", label: "Miroir", sub: "Ton aura de créateur", key: "2" },
  { id: "forge", label: "Forge", sub: "Hooks qui percent", key: "3" },
];

function Clock() {
  const [t, setT] = useState<string>("");
  useEffect(() => {
    const f = () => setT(new Date().toLocaleTimeString("fr-FR", { hour12: false }));
    f();
    const i = setInterval(f, 1000);
    return () => clearInterval(i);
  }, []);
  return <span className="tabular-nums">{t}</span>;
}

export default function Valeira() {
  const [mode, setMode] = useState<Mode>("oracle");
  const [sound, setSoundOn] = useState(false);
  const [link, setLink] = useState<OracleReport["mode"] | null>(null);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      const m = MODES.find((x) => x.key === e.key);
      if (m) {
        setMode(m.id);
        blip(700);
      }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);

  const linkLabel = link === "live" ? ["LIVE", "text-lime"] : link === "hybrid" ? ["HYBRIDE", "text-amber"] : link === "simulation" ? ["SIMULATION", "text-magenta"] : ["EN VEILLE", "text-white/40"];

  return (
    <main className="relative z-10">
      <header className="sticky top-0 z-50 border-b border-cyan/10 bg-void/70 backdrop-blur-xl">
        <div className="mx-auto flex h-[72px] max-w-[1600px] items-center gap-4 px-4">
          <button onClick={() => setMode("oracle")} className="flex items-center gap-2" aria-label="Accueil">
            <svg viewBox="0 0 40 24" className="h-6 w-10" aria-hidden>
              <path d="M2 12 Q20 -6 38 12 Q20 30 2 12Z" fill="none" stroke="#36f1ff" strokeWidth="2" />
              <circle cx="20" cy="12" r="5" fill="#ff3df2" />
            </svg>
            <span className="hidden text-lg font-black tracking-[0.3em] glow-text sm:inline">VALEIRA</span>
          </button>
          <nav className="mx-auto flex gap-1 rounded-2xl border border-white/10 bg-white/[.03] p-1" aria-label="Modes">
            {MODES.map((m) => (
              <button
                key={m.id}
                onClick={() => {
                  setMode(m.id);
                  blip(700);
                }}
                className={`relative rounded-xl px-2.5 py-1.5 text-left transition sm:px-5 ${mode === m.id ? "text-void" : "text-white/70 hover:text-white"}`}
                aria-current={mode === m.id}
              >
                {mode === m.id && <motion.span layoutId="tab" className="absolute inset-0 rounded-xl bg-cyan shadow-[0_0_24px_#36f1ff]" />}
                <span className="relative block text-xs font-bold uppercase tracking-wider sm:text-sm">{m.label}</span>
                <span className="relative hidden font-mono text-[9px] opacity-70 sm:block">{m.sub}</span>
              </button>
            ))}
          </nav>
          <div className="hidden items-center gap-4 font-mono text-[10px] text-white/50 md:flex">
            <span>
              LIEN <span className={linkLabel[1]}>● {linkLabel[0]}</span>
            </span>
            <Clock />
            <button
              onClick={() => {
                setSound(!sound);
                setSoundOn(!sound);
                if (!sound) setTimeout(() => blip(880), 30);
              }}
              className="rounded border border-white/10 px-2 py-1 hover:border-cyan hover:text-cyan"
              aria-pressed={sound}
            >
              SON {sound ? "ON" : "OFF"}
            </button>
          </div>
        </div>
      </header>

      {/* Oracle stays mounted so a scan survives tab switches */}
      <div hidden={mode !== "oracle"}>
        <Oracle onMode={setLink} />
      </div>
      <AnimatePresence mode="wait">
        {mode !== "oracle" && (
          <motion.div key={mode} initial={{ opacity: 0, filter: "blur(8px)" }} animate={{ opacity: 1, filter: "blur(0px)" }} exit={{ opacity: 0, filter: "blur(8px)" }} transition={{ duration: 0.35 }}>
            {mode === "mirror" && <Mirror />}
            {mode === "forge" && <Forge />}
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}
