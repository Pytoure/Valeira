import {
  DollarSign,
  Gauge,
  ShieldCheck,
  LifeBuoy,
  AlertTriangle,
  Lightbulb,
  Plug,
  FileCheck,
  Shield,
  Heart,
  RefreshCw,
  Search,
  Info,
} from 'lucide-react';

import type { IconKey, SentimentLabel } from './terminal-types';

export function formatIconKeyLabel(key: IconKey): string {
  switch (key) {
    case 'feature_gap':
      return 'Feature gap';
    case 'feature_request':
      return 'Feature request';
    case 'community_love':
      return 'Community love';
    case 'switching_intent':
      return 'Switching intent';
    default:
      return key.charAt(0).toUpperCase() + key.slice(1);
  }
}

export function iconKeyDescription(key: IconKey): string {
  switch (key) {
    case 'pricing':
      return 'Cost, value, and packaging concerns.';
    case 'performance':
      return 'Speed, latency, and scale quality.';
    case 'reliability':
      return 'Stability, uptime, and delivery consistency.';
    case 'support':
      return 'Help quality and response experience.';
    case 'feature_gap':
      return 'Missing capabilities blocking users.';
    case 'feature_request':
      return 'Requested improvements and roadmap asks.';
    case 'integration':
      return 'Tooling, SDK, API, and workflow fit.';
    case 'compliance':
      return 'Policy, legal, and governance expectations.';
    case 'trust':
      return 'Brand trust and reputation signals.';
    case 'community_love':
      return 'Strong praise and advocacy signals.';
    case 'switching_intent':
      return 'Mentions of moving to or from alternatives.';
    case 'noise':
      return 'Low-signal chatter without clear actionability.';
    default:
      return 'General topic label.';
  }
}

export function iconKeyGlyph(key: IconKey) {
  switch (key) {
    case 'pricing':
      return <DollarSign className="h-3.5 w-3.5" />;
    case 'performance':
      return <Gauge className="h-3.5 w-3.5" />;
    case 'reliability':
      return <ShieldCheck className="h-3.5 w-3.5" />;
    case 'support':
      return <LifeBuoy className="h-3.5 w-3.5" />;
    case 'feature_gap':
      return <AlertTriangle className="h-3.5 w-3.5" />;
    case 'feature_request':
      return <Lightbulb className="h-3.5 w-3.5" />;
    case 'integration':
      return <Plug className="h-3.5 w-3.5" />;
    case 'compliance':
      return <FileCheck className="h-3.5 w-3.5" />;
    case 'trust':
      return <Shield className="h-3.5 w-3.5" />;
    case 'community_love':
      return <Heart className="h-3.5 w-3.5" />;
    case 'switching_intent':
      return <RefreshCw className="h-3.5 w-3.5" />;
    case 'noise':
      return <Search className="h-3.5 w-3.5" />;
    default:
      return <Info className="h-3.5 w-3.5" />;
  }
}

export function sentimentVisual(sentiment: SentimentLabel) {
  if (sentiment === 'positive') {
    return {
      idle: 'border-[rgba(16,185,129,0.22)] bg-[rgba(16,185,129,0.08)] hover:bg-[rgba(16,185,129,0.12)]',
      active:
        'border-[rgba(16,185,129,0.5)] bg-[rgba(16,185,129,0.16)] shadow-[0_0_0_1px_rgba(16,185,129,0.18)_inset]',
      panel: 'border-[rgba(16,185,129,0.34)] bg-[rgba(16,185,129,0.1)]',
      heading: 'text-[rgba(185,255,229,0.96)]',
      badge: 'border-[rgba(16,185,129,0.35)] bg-[rgba(16,185,129,0.14)] text-[rgba(185,255,229,0.96)]',
    };
  }
  if (sentiment === 'negative') {
    return {
      idle: 'border-[rgba(239,68,68,0.2)] bg-[rgba(239,68,68,0.07)] hover:bg-[rgba(239,68,68,0.11)]',
      active:
        'border-[rgba(239,68,68,0.5)] bg-[rgba(239,68,68,0.15)] shadow-[0_0_0_1px_rgba(239,68,68,0.16)_inset]',
      panel: 'border-[rgba(239,68,68,0.32)] bg-[rgba(239,68,68,0.1)]',
      heading: 'text-[rgba(255,203,203,0.96)]',
      badge: 'border-[rgba(239,68,68,0.35)] bg-[rgba(239,68,68,0.13)] text-[rgba(255,203,203,0.96)]',
    };
  }
  if (sentiment === 'mixed') {
    return {
      idle: 'border-[rgba(0,102,255,0.26)] bg-[rgba(0,102,255,0.08)] hover:bg-[rgba(0,102,255,0.13)]',
      active:
        'border-[rgba(0,102,255,0.5)] bg-[rgba(0,102,255,0.16)] shadow-[0_0_0_1px_rgba(0,102,255,0.2)_inset]',
      panel: 'border-[rgba(0,102,255,0.33)] bg-[rgba(0,102,255,0.1)]',
      heading: 'text-[rgba(181,219,255,0.96)]',
      badge: 'border-[rgba(0,102,255,0.36)] bg-[rgba(0,102,255,0.15)] text-[rgba(181,219,255,0.96)]',
    };
  }
  return {
    idle: 'border-[rgba(148,163,184,0.24)] bg-[rgba(148,163,184,0.08)] hover:bg-[rgba(148,163,184,0.12)]',
    active:
      'border-[rgba(148,163,184,0.48)] bg-[rgba(148,163,184,0.16)] shadow-[0_0_0_1px_rgba(148,163,184,0.16)_inset]',
    panel: 'border-[rgba(148,163,184,0.3)] bg-[rgba(148,163,184,0.1)]',
    heading: 'text-[rgba(224,232,244,0.95)]',
    badge: 'border-[rgba(148,163,184,0.35)] bg-[rgba(148,163,184,0.14)] text-[rgba(224,232,244,0.95)]',
  };
}
