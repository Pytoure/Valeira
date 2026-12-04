'use client';

import { motion } from 'framer-motion';
import { Bug, Gauge, MessageSquareQuote, ShieldCheck, Sparkles, ThumbsUp, TriangleAlert } from 'lucide-react';

interface Testimonial {
  text: string;
  image: string;
  name: string;
  role: string;
  platform: 'reddit' | 'x' | 'linkedin';
}

const testimonials: Testimonial[] = [
  {
    text: 'Bright Data cut our research cycle in half. We can quickly validate product assumptions from social signals.',
    image:
      'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&q=80&w=150&h=150',
    name: 'Briana Patton',
    role: 'Operations Manager',
    platform: 'linkedin',
  },
  {
    text: 'The workflow is clear: question, collect, analyze, decide. That structure helped our PM and growth teams align faster.',
    image:
      'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&q=80&w=150&h=150',
    name: 'Bilal Ahmed',
    role: 'Product Lead',
    platform: 'reddit',
  },
  {
    text: 'We finally see what users actually complain about by platform, instead of relying on scattered anecdotal feedback.',
    image:
      'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?auto=format&fit=crop&q=80&w=150&h=150',
    name: 'Saman Malik',
    role: 'Support Director',
    platform: 'x',
  },
  {
    text: 'Narrative clustering made competitor comparisons practical. We can now respond to concerns with evidence, not guesses.',
    image:
      'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&q=80&w=150&h=150',
    name: 'Omar Raza',
    role: 'CEO',
    platform: 'linkedin',
  },
  {
    text: 'The replayable sessions are excellent for weekly reporting. Stakeholders can open prior runs and inspect exact evidence.',
    image:
      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=150&h=150',
    name: 'Zainab Hussain',
    role: 'Project Manager',
    platform: 'reddit',
  },
  {
    text: 'The team is more confident launching updates now because we monitor sentiment shifts in near real time.',
    image:
      'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&q=80&w=150&h=150',
    name: 'Aliza Khan',
    role: 'Business Analyst',
    platform: 'x',
  },
  {
    text: 'Quality filtering removed low-value noise and exposed high-signal user takes we were missing before.',
    image:
      'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&q=80&w=150&h=150',
    name: 'Farhan Siddiqui',
    role: 'Marketing Director',
    platform: 'reddit',
  },
  {
    text: 'This is now part of our pre-launch checklist. We can detect trust or reliability concerns before they grow.',
    image:
      'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&q=80&w=150&h=150',
    name: 'Sana Sheikh',
    role: 'Sales Manager',
    platform: 'linkedin',
  },
  {
    text: 'The dashboard gives me both the executive view and the raw post evidence. It is easy to explain and defend.',
    image:
      'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&q=80&w=150&h=150',
    name: 'Hassan Ali',
    role: 'E-commerce Manager',
    platform: 'x',
  },
];

const summaryFeatures = [
  { label: 'Strong coverage and speed', icon: Gauge },
  { label: 'Positive feedback', icon: ThumbsUp },
  { label: 'Negative sentiment', icon: TriangleAlert },
  { label: 'Trust and reliability concerns', icon: ShieldCheck },
  { label: 'Technical problems and bugs', icon: Bug },
] as const;

const sentiment = [
  { label: 'Positive', value: 61 },
  { label: 'Neutral', value: 24 },
  { label: 'Mixed', value: 9 },
  { label: 'Negative', value: 6 },
];

const firstColumn = testimonials.slice(0, 3);
const secondColumn = testimonials.slice(3, 6);
const thirdColumn = testimonials.slice(6, 9);

const platformStyles: Record<Testimonial['platform'], string> = {
  reddit: 'border-[rgba(255,94,58,0.45)] bg-[rgba(255,94,58,0.12)] text-[rgba(255,170,148,0.95)]',
  x: 'border-[rgba(120,196,255,0.45)] bg-[rgba(120,196,255,0.1)] text-[rgba(189,229,255,0.95)]',
  linkedin: 'border-[rgba(0,102,255,0.45)] bg-[rgba(0,102,255,0.14)] text-[rgba(185,219,255,0.95)]',
};

function TestimonialsColumn({
  testimonials: items,
  className,
  duration = 16,
}: {
  testimonials: Testimonial[];
  className?: string;
  duration?: number;
}) {
  return (
    <div className={className}>
      <motion.ul
        animate={{ y: '-50%' }}
        transition={{ duration, repeat: Infinity, ease: 'linear' }}
        className="flex flex-col gap-4"
      >
        {[...items, ...items].map(({ text, image, name, role, platform }, idx) => (
          <li
            key={`${name}-${role}-${idx}`}
            className="rounded-2xl border border-white/12 bg-white/[0.04] p-4 shadow-[0_20px_45px_-34px_rgba(0,102,255,0.55)] backdrop-blur-xl"
            aria-hidden={idx >= items.length}
          >
            <span
              className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] ${platformStyles[platform]}`}
            >
              {platform}
            </span>
            <p className="mt-3 text-sm leading-relaxed text-white/84">{text}</p>
            <footer className="mt-4 flex items-center gap-3">
              <img
                width={40}
                height={40}
                src={image}
                alt={`Avatar of ${name}`}
                className="h-10 w-10 rounded-full border border-white/20 object-cover"
                loading="lazy"
              />
              <div className="flex flex-col">
                <cite className="text-sm font-semibold not-italic text-white/92">{name}</cite>
                <span className="text-xs text-white/58">{role}</span>
              </div>
            </footer>
          </li>
        ))}
      </motion.ul>
    </div>
  );
}

export default function TestimonialV2() {
  return (
    <section className="relative mt-8 overflow-hidden rounded-[32px] border border-white/10 bg-white/[0.035] p-6 sm:p-8">
      <div className="panel-sheen pointer-events-none absolute inset-0 rounded-[32px]" />

      <div className="relative">
        <div className="inline-flex items-center gap-2 rounded-full border border-[rgba(0,102,255,0.45)] bg-[rgba(0,102,255,0.12)] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[rgba(190,227,255,0.96)]">
          <MessageSquareQuote className="h-3.5 w-3.5" />
          What Users Are Saying
        </div>

        <div className="mt-5 grid gap-4 lg:grid-cols-[1.12fr_0.88fr]">
          <div className="max-h-[760px] overflow-hidden rounded-2xl border border-white/10 bg-black/20 p-4 [mask-image:linear-gradient(to_bottom,transparent,black_8%,black_92%,transparent)]">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              <TestimonialsColumn testimonials={firstColumn} duration={15} />
              <TestimonialsColumn testimonials={secondColumn} className="hidden md:block" duration={19} />
              <TestimonialsColumn testimonials={thirdColumn} className="hidden xl:block" duration={17} />
            </div>
          </div>

          <div className="flex flex-col gap-4">
            <div className="rounded-2xl border border-white/10 bg-black/20 p-5">
              <div className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.12em] text-white/55 uppercase">
                <Sparkles className="h-3.5 w-3.5 text-[var(--blue)]" />
                Opinion Summary
              </div>
              <h3 className="mt-3 text-xl font-semibold text-white/92">
                Users see strong coverage and speed, with pricing and onboarding as friction points.
              </h3>
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                {summaryFeatures.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.label}
                      className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-2.5 py-2 text-xs text-white/78"
                    >
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-[rgba(0,102,255,0.36)] bg-[rgba(0,102,255,0.15)] text-[rgba(182,220,255,0.95)]">
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <span>{item.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-black/20 p-5">
              <div className="flex items-center gap-2 text-[11px] font-semibold tracking-[0.12em] text-white/55 uppercase">
                <ThumbsUp className="h-3.5 w-3.5 text-[rgba(120,196,255,0.95)]" />
                Sentiment Snapshot
              </div>
              <div className="mt-4 space-y-3">
                {sentiment.map((item) => (
                  <div key={item.label}>
                    <div className="flex items-center justify-between text-xs text-white/74">
                      <span>{item.label}</span>
                      <span>{item.value}%</span>
                    </div>
                    <div className="mt-1.5 h-2 rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[var(--blue)] via-[rgba(120,196,255,0.95)] to-[rgba(178,224,255,0.95)]"
                        style={{ width: `${item.value}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-4 rounded-xl border border-[rgba(255,82,28,0.35)] bg-[rgba(255,82,28,0.12)] p-3 text-xs text-[rgba(255,202,184,0.96)]">
                <div className="flex items-center gap-2 font-semibold">
                  <TriangleAlert className="h-3.5 w-3.5" />
                  Most common negative theme
                </div>
                <p className="mt-1 text-[11px] text-[rgba(255,222,209,0.85)]">Pricing clarity vs value expectation</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
