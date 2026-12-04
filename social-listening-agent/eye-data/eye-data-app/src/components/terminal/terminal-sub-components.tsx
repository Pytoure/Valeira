import type { ReactNode } from 'react';
import { X } from 'lucide-react';

import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { LoadRipple } from '@/components/ui/load-ripple';

export function EmptyCard({ label }: { label: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-[var(--panel-2)] px-3 py-2">
      <div className="flex items-center justify-between">
        <div className="text-xs font-medium text-white/65">{label}</div>
        <div className="h-2 w-20 overflow-hidden rounded-full bg-white/10">
          <div className="h-2 w-10 rounded-full bg-white/20" />
        </div>
      </div>
      <div className="mt-2 h-10 rounded-xl border border-dashed border-white/10 bg-black/10" />
    </div>
  );
}

export function WorkspaceLoading({
  title,
  subtitle,
  stage,
}: {
  title: string;
  subtitle: string;
  stage?: string;
}) {
  return (
    <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-black/25">
      <div className="pointer-events-none absolute inset-0 opacity-80 [background-image:radial-gradient(circle_at_20%_20%,rgba(0,102,255,0.18),transparent_55%),radial-gradient(circle_at_80%_60%,rgba(80,166,255,0.14),transparent_55%)]" />
      <div className="pointer-events-none absolute inset-0 opacity-70 [background-image:linear-gradient(rgba(255,255,255,0.06)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.05)_1px,transparent_1px)] [background-size:54px_54px]" />
      <div className="relative grid h-[56vh] min-h-[340px] place-items-center px-4">
        <div className="flex flex-col items-center text-center">
          <LoadRipple compact />
          <div className="mt-3 text-sm font-semibold text-white/86">{title}</div>
          <div className="mt-1 max-w-md text-xs leading-relaxed text-white/55">{subtitle}</div>
          {stage ? <div className="mt-2 text-[11px] text-[rgba(173,212,255,0.95)]">{stage}</div> : null}
        </div>
      </div>
    </div>
  );
}

export function Drawer({
  open,
  title,
  subtitle,
  children,
  onClose,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  children: ReactNode;
  onClose: () => void;
}) {
  return (
    <div className={cn('fixed inset-0 z-[60] transition-opacity', open ? 'opacity-100' : 'opacity-0 pointer-events-none')}>
      <div
        className={cn('absolute inset-0 bg-black/55 backdrop-blur-sm transition-opacity', open ? 'opacity-100' : 'opacity-0')}
        onClick={onClose}
      />
      <div
        className={cn(
          'absolute right-3 top-20 bottom-4 w-[min(520px,calc(100%-1.5rem))] transition-transform duration-300',
          open ? 'translate-x-0' : 'translate-x-[110%]',
        )}
      >
        <div className="h-full overflow-hidden rounded-3xl border border-white/10 bg-[#070b14]/95 shadow-[0_40px_100px_-55px_var(--shadow)]">
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
            <div>
              <div className="text-sm font-semibold text-white/90">{title}</div>
              <div className="text-[11px] text-white/45">{subtitle || 'Evidence and excerpts'}</div>
            </div>
            <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close drawer">
              <X className="h-4 w-4" />
            </Button>
          </div>
          <div className="h-full overflow-auto px-4 py-3 pb-24">{children}</div>
        </div>
      </div>
    </div>
  );
}
