import type { ReactNode } from 'react';
import {
  Activity,
  ArrowRight,
  Database,
  FileCheck,
  Globe,
  Network,
  Search,
  ShieldCheck,
  Sparkles,
  Workflow,
} from 'lucide-react';

import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/Badge';

function Box({
  title,
  subtitle,
  icon,
  tone = 'neutral',
}: {
  title: string;
  subtitle: string;
  icon: ReactNode;
  tone?: 'neutral' | 'blue' | 'orange' | 'teal';
}) {
  const toneClass =
    tone === 'blue'
      ? 'border-[rgba(0,102,255,0.28)] bg-[rgba(0,102,255,0.08)]'
      : tone === 'orange'
        ? 'border-[rgba(255,82,28,0.28)] bg-[rgba(255,82,28,0.08)]'
        : tone === 'teal'
          ? 'border-[rgba(20,184,166,0.28)] bg-[rgba(20,184,166,0.08)]'
          : 'border-white/10 bg-white/[0.03]';

  return (
    <div className={cn('rounded-2xl border p-4', toneClass)}>
      <div className="flex items-start gap-3">
        <div className="mt-0.5 text-white/70">{icon}</div>
        <div className="min-w-0">
          <div className="text-sm font-semibold text-white/90">{title}</div>
          <div className="mt-1 text-xs leading-relaxed text-white/55">{subtitle}</div>
        </div>
      </div>
    </div>
  );
}

function Arrow() {
  return (
    <div className="hidden items-center justify-center lg:flex">
      <div className="grid h-10 w-10 place-items-center rounded-full border border-white/10 bg-white/[0.03]">
        <ArrowRight className="h-4 w-4 text-white/55" />
      </div>
    </div>
  );
}

export function ArchitectureDiagram({ className }: { className?: string }) {
  const stageChips = [
    'Keyword Strategy',
    'Social + Web Search',
    'Evidence Build',
    'Prioritize Posts',
    'AI Post Analysis',
    'Build Categories',
    'Executive Brief',
    'Persist + Replay',
  ];

  return (
    <div className={cn('relative overflow-hidden rounded-3xl border border-white/10 bg-black/25 p-4 lg:p-5', className)}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs font-semibold tracking-[0.22em] text-white/45">ARCHITECTURE</div>
          <div className="mt-1 text-lg font-semibold text-white/90">How the live product actually runs</div>
        </div>
        <Badge className="mono">SSE streaming + DB persistence at every stage</Badge>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {stageChips.map((stage) => (
          <span
            key={stage}
            className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] text-white/70"
          >
            {stage}
          </span>
        ))}
      </div>

      <div className="mt-4 grid gap-3 lg:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr]">
        <Box
          title="User question"
          subtitle="User asks what people think about a company/topic."
          icon={<Network className="h-5 w-5" />}
        />
        <Arrow />
        <Box
          title="Layer-1 keyword planner (AI)"
          subtitle="Generates focused keywords (default 7) used as search seeds."
          icon={<Sparkles className="h-5 w-5" />}
          tone="teal"
        />
        <Arrow />
        <Box
          title="Social collection (Bright Data)"
          subtitle="Reddit keyword dataset + SERP top-up for Reddit/X/LinkedIn mentions."
          icon={<Search className="h-5 w-5" />}
          tone="blue"
        />
        <Arrow />
        <Box
          title="Unstructured discovery"
          subtitle="SERP expands beyond social into blogs, reviews, and forums."
          icon={<Globe className="h-5 w-5" />}
          tone="blue"
        />
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr]">
        <Box
          title="Evidence build"
          subtitle="Normalizes links into evidence items. Optional markdown extraction runs with strict budget/timeouts."
          icon={<FileCheck className="h-5 w-5" />}
          tone="orange"
        />
        <Arrow />
        <Box
          title="Prioritization + ranking"
          subtitle="Deterministic scoring by recency, relevance, engagement, and text richness."
          icon={<Activity className="h-5 w-5" />}
          tone="orange"
        />
        <Arrow />
        <Box
          title="AI post analysis (batched)"
          subtitle="Classifies each post sentiment/category, writes takeaways, risk/opportunity tags, and confidence."
          icon={<Sparkles className="h-5 w-5" />}
          tone="teal"
        />
        <Arrow />
        <Box
          title="Narratives + executive brief"
          subtitle="Synthesizes categories and final brief with actions and coverage/confidence notes."
          icon={<Workflow className="h-5 w-5" />}
          tone="teal"
        />
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-[1fr_auto_1fr]">
        <Box
          title="Persistence + replay"
          subtitle="Session events and result artifacts are stored for session history and reload."
          icon={<Database className="h-5 w-5" />}
        />
        <Arrow />
        <Box
          title="Terminal UI"
          subtitle="Streams progress/events live, then renders explorer cards, narrative map, and trace/replay."
          icon={<Network className="h-5 w-5" />}
        />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">
        <Badge className="mono">
          <ShieldCheck className="h-3 w-3" />
          filter official self-posts on X/LinkedIn
        </Badge>
        <Badge className="mono">
          <Sparkles className="h-3 w-3" />
          provider: OpenAI / OpenRouter / NVIDIA (NIM)
        </Badge>
        <Badge className="mono">
          <Database className="h-3 w-3" />
          session-first storage model
        </Badge>
      </div>
    </div>
  );
}
