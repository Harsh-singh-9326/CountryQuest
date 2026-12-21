import type { EloTier } from '../../shared/types';

const TIER_STYLES: Record<EloTier, string> = {
  Bronze: 'border-amber-700/60 bg-amber-950/40 text-amber-400',
  Silver: 'border-slate-500/60 bg-slate-800/60 text-slate-200',
  Gold: 'border-yellow-500/60 bg-yellow-950/40 text-yellow-300',
  Platinum: 'border-cyan-500/60 bg-cyan-950/40 text-cyan-300',
  Diamond: 'border-sky-400/60 bg-sky-950/50 text-sky-300',
  Champion: 'border-rose-500/60 bg-rose-950/50 text-rose-300',
};

export function TierBadge({ tier }: { tier: EloTier }) {
  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${TIER_STYLES[tier]}`}
    >
      {tier}
    </span>
  );
}
