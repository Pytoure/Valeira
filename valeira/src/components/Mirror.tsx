"use client";
import { AnimatePresence, motion, useMotionValue, useSpring, useTransform } from "framer-motion";
import { useState } from "react";
import { buildAura, demoCreatorPosts, parsePosts, type AuraReport } from "@/engine/aura";
import { blip, sweep } from "./sound";
import { CountUp, Heatmap, HexRadar } from "./viz";

const PLACEHOLDER = `Colle tes posts, un par ligne, avec les vues devant :
12.5k | J'ai testé la routine 5h du matin pendant 30 jours
3400 | Petit vlog du dimanche
48k | Personne ne parle de cette erreur qui tue tes vues`;

function downloadCard(a: AuraReport, handle: string) {
  const W = 1080;
  const H = 1350;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const x = c.getContext("2d")!;
  const g = x.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, "#05070f");
  g.addColorStop(0.5, "#0b1230");
  g.addColorStop(1, "#1a0526");
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  const glow = x.createRadialGradient(W / 2, 520, 50, W / 2, 520, 520);
  glow.addColorStop(0, a.archetype.color + "55");
  glow.addColorStop(1, "transparent");
  x.fillStyle = glow;
  x.fillRect(0, 0, W, H);
  x.strokeStyle = a.archetype.color;
  x.lineWidth = 4;
  x.strokeRect(40, 40, W - 80, H - 80);
  x.textAlign = "center";
  x.fillStyle = "#36f1ff";
  x.font = "600 34px monospace";
  x.fillText("VALEIRA · AURA SCAN", W / 2, 130);
  x.fillStyle = "#fff";
  x.font = "900 300px sans-serif";
  x.shadowColor = a.archetype.color;
  x.shadowBlur = 60;
  x.fillText(String(a.score), W / 2, 520);
  x.shadowBlur = 0;
  x.fillStyle = a.archetype.color;
  x.font = "900 96px sans-serif";
  x.fillText(a.archetype.name, W / 2, 660);
  x.fillStyle = "#ffffffcc";
  x.font = "500 36px sans-serif";
  x.fillText(a.rank + " des créateurs scannés", W / 2, 730);
  x.font = "italic 30px sans-serif";
  x.fillStyle = "#ffffffaa";
  const words = a.archetype.tagline.split(" ");
  let line = "";
  let y = 820;
  for (const w of words) {
    if (x.measureText(line + w).width > 860) {
      x.fillText(line.trim(), W / 2, y);
      line = "";
      y += 44;
    }
    line += w + " ";
  }
  x.fillText(line.trim(), W / 2, y);
  x.textAlign = "left";
  x.font = "600 28px monospace";
  a.axes.forEach((ax, i) => {
    const yy = 980 + i * 46;
    x.fillStyle = "#ffffffaa";
    x.fillText(ax.label.toUpperCase(), 140, yy);
    x.fillStyle = "#ffffff14";
    x.fillRect(470, yy - 22, 470, 18);
    x.fillStyle = a.archetype.color;
    x.fillRect(470, yy - 22, 470 * ax.value, 18);
  });
  x.textAlign = "center";
  x.fillStyle = "#36f1ff";
  x.font = "600 30px monospace";
  x.fillText(handle || "@toi", W / 2, H - 80);
  const link = document.createElement("a");
  link.download = `valeira-aura-${a.score}.png`;
  link.href = c.toDataURL("image/png");
  link.click();
}

function HoloCard({ a, handle }: { a: AuraReport; handle: string }) {
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const rx = useSpring(useTransform(my, [-0.5, 0.5], [14, -14]), { stiffness: 150, damping: 15 });
  const ry = useSpring(useTransform(mx, [-0.5, 0.5], [-14, 14]), { stiffness: 150, damping: 15 });
  const shine = useTransform(mx, [-0.5, 0.5], ["0%", "100%"]);
  return (
    <motion.div
      onMouseMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        mx.set((e.clientX - r.left) / r.width - 0.5);
        my.set((e.clientY - r.top) / r.height - 0.5);
      }}
      onMouseLeave={() => {
        mx.set(0);
        my.set(0);
      }}
      style={{ rotateX: rx, rotateY: ry, transformPerspective: 900, borderColor: a.archetype.color, boxShadow: `0 0 60px -10px ${a.archetype.color}` }}
      initial={{ opacity: 0, rotateY: -90 }}
      animate={{ opacity: 1, rotateY: 0 }}
      transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
      className="relative mx-auto w-full max-w-sm overflow-hidden rounded-3xl border-2 bg-gradient-to-br from-[#070b1a] via-[#0b1230] to-[#1a0526] p-7 text-center"
    >
      <motion.div className="pointer-events-none absolute inset-0 opacity-40 mix-blend-color-dodge" style={{ background: "linear-gradient(115deg, transparent 30%, rgba(54,241,255,.5), rgba(255,61,242,.5), transparent 70%)", backgroundSize: "250% 100%", backgroundPositionX: shine }} />
      <p className="hud-label">Aura scan · {a.postCount} posts</p>
      <div className="my-2 text-[110px] font-black leading-none tabular-nums" style={{ textShadow: `0 0 40px ${a.archetype.color}` }}>
        <CountUp value={a.score} />
      </div>
      <p className="text-3xl font-black tracking-wider" style={{ color: a.archetype.color }}>
        {a.archetype.name}
      </p>
      <p className="mt-1 font-mono text-xs text-white/70">{a.rank} des créateurs scannés</p>
      <p className="mt-3 text-sm italic text-white/70">{a.archetype.tagline}</p>
      <HexRadar axes={a.axes} color={a.archetype.color} />
      <p className="font-mono text-xs text-cyan">{handle || "@toi"}</p>
    </motion.div>
  );
}

export default function Mirror() {
  const [raw, setRaw] = useState("");
  const [handle, setHandle] = useState("");
  const [aura, setAura] = useState<AuraReport | null>(null);
  const [busy, setBusy] = useState(false);

  function reveal(text: string) {
    const posts = text === "__demo__" ? demoCreatorPosts(handle || "demo") : parsePosts(text);
    if (posts.length < 3) return;
    setBusy(true);
    setAura(null);
    sweep();
    setTimeout(() => {
      setAura(buildAura(posts));
      setBusy(false);
      blip(1500, 0.25, "triangle", 0.05);
    }, 1500);
  }

  const count = parsePosts(raw).length;

  return (
    <section className="mx-auto grid max-w-[1400px] gap-6 px-4 pb-16 pt-6 lg:grid-cols-[420px_1fr]">
      <div className="space-y-4">
        <div>
          <h2 className="text-4xl font-black tracking-tight">
            <span className="holo">MIROIR</span>
          </h2>
          <p className="mt-2 text-white/60">Donne-moi tes posts. Je révèle ton aura de créateur, tes posts supernova et l&apos;heure où ton public t&apos;attend.</p>
        </div>
        <div className="panel space-y-3 p-4">
          <label className="hud-label block" htmlFor="handle">Ton pseudo</label>
          <input id="handle" value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="@toi" className="w-full rounded-lg border border-white/10 bg-void/60 px-3 py-2 font-mono text-sm outline-none focus:border-cyan" />
          <label className="hud-label block" htmlFor="posts">Tes posts</label>
          <textarea id="posts" value={raw} onChange={(e) => setRaw(e.target.value)} placeholder={PLACEHOLDER} rows={10} className="scroll-thin w-full resize-none rounded-lg border border-white/10 bg-void/60 px-3 py-2 font-mono text-xs leading-relaxed outline-none focus:border-cyan" />
          <div className="flex gap-2">
            <button disabled={count < 3 || busy} onClick={() => reveal(raw)} className="flex-1 rounded-xl bg-magenta py-2.5 font-mono text-xs font-bold uppercase tracking-widest text-void shadow-[0_0_24px_#ff3df2] transition hover:bg-white disabled:opacity-30 disabled:shadow-none">
              Révéler mon aura
            </button>
            <button disabled={busy} onClick={() => reveal("__demo__")} className="rounded-xl border border-cyan/40 px-3 font-mono text-[11px] uppercase text-cyan hover:bg-cyan/10">
              Démo
            </button>
          </div>
          <p className="font-mono text-[10px] text-white/40">{count < 3 ? "Minimum 3 posts." : `${count} posts prêts.`} Analyse 100 % locale : rien ne quitte ton navigateur.</p>
        </div>
      </div>

      <div className="min-h-[600px]">
        <AnimatePresence mode="wait">
          {busy && (
            <motion.div key="busy" className="flex h-full min-h-[600px] flex-col items-center justify-center gap-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <motion.div className="h-40 w-40 rounded-full border-2 border-magenta" animate={{ scale: [1, 1.3, 1], opacity: [1, 0.4, 1], rotate: 360 }} transition={{ duration: 1.5, repeat: Infinity }} style={{ boxShadow: "0 0 80px #ff3df2" }} />
              <p className="font-mono text-sm text-magenta">Lecture de ta trajectoire…</p>
            </motion.div>
          )}
          {aura && !busy && (
            <motion.div key="aura" className="grid gap-4 xl:grid-cols-[400px_1fr]" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <div className="space-y-3">
                <HoloCard a={aura} handle={handle} />
                <button onClick={() => downloadCard(aura, handle)} className="w-full rounded-xl border border-cyan/50 py-2 font-mono text-xs uppercase tracking-widest text-cyan hover:bg-cyan/10">
                  ⇩ Télécharger ma carte (story 4:5)
                </button>
              </div>
              <div className="space-y-4">
                <div className="panel p-5">
                  <p className="hud-label mb-2 text-magenta">Prophétie</p>
                  <p className="text-white/90">{aura.prophecy}</p>
                </div>
                <div className="panel p-5">
                  <p className="hud-label mb-3">Tes posts vs ta moyenne ({Intl.NumberFormat("fr-FR", { notation: "compact" }).format(aura.baseline)} vues)</p>
                  <div className="scroll-thin max-h-[300px] space-y-2 overflow-y-auto pr-2">
                    {aura.outliers.map((o, i) => {
                      const color = { nova: "#ff3df2", rising: "#36f1ff", baseline: "#ffffff55", dim: "#4d7cff" }[o.tier];
                      return (
                        <div key={o.id} className="flex items-center gap-3 text-sm">
                          <span className="w-14 shrink-0 text-right font-mono font-bold tabular-nums" style={{ color }}>×{o.multiplier}</span>
                          <div className="relative h-6 flex-1 overflow-hidden rounded bg-white/5">
                            <motion.div className="absolute inset-y-0 left-0" style={{ background: color, opacity: 0.35 }} initial={{ width: 0 }} animate={{ width: `${Math.min(100, (o.multiplier / aura.outliers[0].multiplier) * 100)}%` }} transition={{ delay: i * 0.04 }} />
                            <span className="relative block truncate px-2 leading-6 text-white/85">{o.text}</span>
                          </div>
                          {o.tier === "nova" && <span className="font-mono text-[9px] text-magenta">SUPERNOVA</span>}
                        </div>
                      );
                    })}
                  </div>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="panel p-5">
                    <p className="hud-label mb-3">Tes hooks gagnants</p>
                    {aura.bestHooks.length ? (
                      <ul className="space-y-2 text-sm">
                        {aura.bestHooks.map((h) => (
                          <li key={h.text} className="flex gap-2">
                            <span className="font-mono text-lime">{h.grade}</span>
                            <span className="text-white/85">{h.text}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-sm text-white/50">Pas encore de supernova. Passe tes brouillons dans la Forge.</p>
                    )}
                  </div>
                  <div className="panel p-5">
                    <p className="hud-label mb-3">Quand ton public t&apos;attend</p>
                    {aura.heat.flat().some((v) => v > 0) ? <Heatmap heat={aura.heat} /> : <p className="text-sm text-white/50">Ajoute des dates à tes posts (mode démo) pour voir la carte horaire.</p>}
                  </div>
                </div>
              </div>
            </motion.div>
          )}
          {!aura && !busy && (
            <motion.div key="empty" className="flex min-h-[600px] items-center justify-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              <div className="text-center">
                <div className="mx-auto mb-6 h-56 w-40 rounded-3xl border-2 border-dashed border-white/15" />
                <p className="font-mono text-sm text-white/40">Ta carte d&apos;aura apparaîtra ici.</p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}
