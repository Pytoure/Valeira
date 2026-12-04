'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Bug,
  CircleDollarSign,
  DatabaseZap,
  Gauge,
  MessageCircleMore,
  Network,
  ShieldCheck,
  Sparkles,
  ThumbsUp,
  TriangleAlert,
  TrendingUp,
} from 'lucide-react';

type Status = 'idle' | 'loading' | 'success';

type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
  size: number;
};

const ORBIT_ITEMS = [
  { label: 'Sentiment', icon: MessageCircleMore, tone: 'blue' },
  { label: 'Mentions', icon: TrendingUp, tone: 'cyan' },
  { label: 'Narratives', icon: Network, tone: 'teal' },
  { label: 'Risks', icon: ShieldCheck, tone: 'orange' },
  { label: 'Signals', icon: Activity, tone: 'violet' },
  { label: 'ROI', icon: CircleDollarSign, tone: 'blue' },
] as const;

const FEATURE_ITEMS = [
  { label: 'Strong coverage and speed', icon: Gauge },
  { label: 'Positive feedback', icon: ThumbsUp },
  { label: 'Negative sentiment', icon: TriangleAlert },
  { label: 'Trust and reliability concerns', icon: ShieldCheck },
  { label: 'Technical problems and bugs', icon: Bug },
] as const;

function toneClass(tone: (typeof ORBIT_ITEMS)[number]['tone']) {
  switch (tone) {
    case 'orange':
      return 'border-[rgba(255,82,28,0.35)] bg-[rgba(255,82,28,0.12)] text-[rgba(255,196,171,0.96)]';
    case 'teal':
      return 'border-[rgba(20,184,166,0.35)] bg-[rgba(20,184,166,0.12)] text-[rgba(176,238,229,0.96)]';
    case 'cyan':
      return 'border-[rgba(120,196,255,0.35)] bg-[rgba(120,196,255,0.12)] text-[rgba(193,230,255,0.96)]';
    case 'violet':
      return 'border-[rgba(165,180,252,0.35)] bg-[rgba(165,180,252,0.12)] text-[rgba(217,224,255,0.96)]';
    case 'blue':
    default:
      return 'border-[rgba(0,102,255,0.35)] bg-[rgba(0,102,255,0.12)] text-[rgba(187,219,255,0.96)]';
  }
}

export function WaitlistHero() {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<Status>('idle');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!email.trim()) return;

    setStatus('loading');

    timeoutRef.current = setTimeout(() => {
      setStatus('success');
      setEmail('');
      fireConfetti();
      timeoutRef.current = setTimeout(() => setStatus('idle'), 2200);
    }, 1100);
  };

  const fireConfetti = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = canvas.offsetWidth;
    canvas.height = canvas.offsetHeight;

    const particles: Particle[] = [];
    const colors = ['#0066ff', '#78c4ff', '#14b8a6', '#ff521c', '#dbeafe'];

    const createParticle = (): Particle => ({
      x: canvas.width / 2,
      y: canvas.height / 2,
      vx: (Math.random() - 0.5) * 11,
      vy: (Math.random() - 2) * 9,
      life: 100,
      color: colors[Math.floor(Math.random() * colors.length)],
      size: Math.random() * 3 + 1.5,
    });

    for (let i = 0; i < 64; i += 1) {
      particles.push(createParticle());
    }

    const animate = () => {
      if (!particles.length) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        return;
      }

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.35;
        p.life -= 2;

        ctx.fillStyle = p.color;
        ctx.globalAlpha = Math.max(0, p.life / 100);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }

      for (let i = particles.length - 1; i >= 0; i -= 1) {
        if (particles[i].life <= 0) particles.splice(i, 1);
      }

      requestAnimationFrame(animate);
    };

    animate();
  };

  return (
    <section className="relative mt-8 rounded-[32px] border border-white/10 bg-white/[0.035] p-6 shadow-[0_40px_120px_-70px_var(--shadow)] backdrop-blur-2xl sm:p-8">
      <div className="panel-sheen pointer-events-none absolute inset-0 rounded-[32px]" />

      <div className="relative mx-auto flex min-h-[520px] max-w-[940px] items-center justify-center overflow-hidden rounded-[28px] border border-white/10 bg-black/25 px-4 py-8 sm:px-8">
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute left-1/2 top-1/2 h-[560px] w-[560px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/10 opacity-70" />
          <div className="absolute left-1/2 top-1/2 h-[440px] w-[440px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/10 opacity-75" />
          <div className="absolute left-1/2 top-1/2 h-[320px] w-[320px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/10 opacity-80" />
        </div>

        <div className="pointer-events-none absolute left-1/2 top-1/2 h-[560px] w-[560px] -translate-x-1/2 -translate-y-1/2 animate-[spin_28s_linear_infinite]">
          {ORBIT_ITEMS.map((item, index) => {
            const Icon = item.icon;
            const angle = (360 / ORBIT_ITEMS.length) * index;
            return (
              <div
                key={`orbit_outer_${item.label}`}
                className="absolute left-1/2 top-1/2"
                style={{ transform: `rotate(${angle}deg) translateY(-278px)` }}
              >
                <div className="pointer-events-auto -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/15 bg-black/35 px-3 py-1.5 backdrop-blur-xl">
                  <div className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] ${toneClass(item.tone)}`}>
                    <Icon className="h-3.5 w-3.5" />
                    {item.label}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="pointer-events-none absolute left-1/2 top-1/2 h-[440px] w-[440px] -translate-x-1/2 -translate-y-1/2 animate-[spin_22s_linear_infinite_reverse]">
          {ORBIT_ITEMS.slice(0, 4).map((item, index) => {
            const Icon = item.icon;
            const angle = (360 / 4) * index + 22;
            return (
              <div
                key={`orbit_inner_${item.label}`}
                className="absolute left-1/2 top-1/2"
                style={{ transform: `rotate(${angle}deg) translateY(-216px)` }}
              >
                <div className="inline-flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-white/[0.06] text-white/70 backdrop-blur">
                  <Icon className="h-4 w-4" />
                </div>
              </div>
            );
          })}
        </div>

        <div className="relative z-10 w-full max-w-[620px]">
          <canvas
            ref={canvasRef}
            className="pointer-events-none absolute left-1/2 top-1/2 z-20 h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2"
          />

          <div className="relative overflow-hidden rounded-[28px] border border-white/12 bg-[rgba(5,9,19,0.82)] p-6 text-center shadow-[0_35px_100px_-60px_rgba(0,102,255,0.7)] backdrop-blur-2xl sm:p-8">
            <div className="mx-auto inline-flex items-center gap-2 rounded-full border border-[rgba(0,102,255,0.45)] bg-[rgba(0,102,255,0.12)] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[rgba(182,220,255,0.95)]">
              <DatabaseZap className="h-3.5 w-3.5" />
              Live Social Intelligence
            </div>

            <h2 className="mt-4 text-3xl font-semibold leading-tight text-white/92 sm:text-5xl">
              Search social signals.
              <br />
              Open the evidence map.
            </h2>
            <p className="mx-auto mt-3 max-w-[500px] text-sm text-white/66 sm:text-base">
              Track what users are saying across Reddit, X, and LinkedIn, then move directly from narrative insight to source posts.
            </p>

            <div className="mx-auto mt-4 grid max-w-[560px] gap-2 sm:grid-cols-2">
              {FEATURE_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.label}
                    className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-left text-xs text-white/80"
                  >
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-[rgba(0,102,255,0.38)] bg-[rgba(0,102,255,0.15)] text-[rgba(182,220,255,0.95)]">
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <span>{item.label}</span>
                  </div>
                );
              })}
            </div>

            <div className="mx-auto mt-5 max-w-[520px]">
              <form onSubmit={handleSubmit} className="relative h-[58px]">
                <input
                  type="email"
                  required
                  placeholder="name@email.com"
                  value={email}
                  disabled={status === 'loading'}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-full w-full rounded-full border border-white/12 bg-white/[0.05] pl-5 pr-[160px] text-sm text-white/90 outline-none placeholder:text-white/45 disabled:opacity-75"
                />

                <div className="absolute bottom-1.5 right-1.5 top-1.5">
                  <button
                    type="submit"
                    disabled={status === 'loading'}
                    className="inline-flex h-full min-w-[142px] items-center justify-center rounded-full border border-[rgba(0,102,255,0.42)] bg-[rgba(0,102,255,0.22)] px-4 text-sm font-semibold text-[rgba(199,228,255,0.98)] transition hover:bg-[rgba(0,102,255,0.3)] disabled:cursor-wait disabled:opacity-80"
                  >
                    {status === 'loading' ? (
                      <span className="inline-flex items-center gap-2">
                        <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/35 border-t-white" />
                        Joining...
                      </span>
                    ) : status === 'success' ? (
                      <span className="inline-flex items-center gap-2">
                        <Sparkles className="h-4 w-4" />
                        You&apos;re in
                      </span>
                    ) : (
                      'Join waitlist'
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
