import type { EloTier } from '../../shared/types';

const TIER_STYLES: Record<EloTier, { pill: string; accent: string }> = {
  Bronze: {
    pill: 'border-amber-700/70 bg-amber-950/60 text-amber-300',
    accent: '#D97706',
  },
  Silver: {
    pill: 'border-slate-400/70 bg-slate-800/70 text-slate-100',
    accent: '#CBD5E1',
  },
  Gold: {
    pill: 'border-yellow-400/70 bg-yellow-950/60 text-yellow-200',
    accent: '#FACC15',
  },
  Platinum: {
    pill: 'border-cyan-400/70 bg-cyan-950/60 text-cyan-200',
    accent: '#22D3EE',
  },
  Diamond: {
    pill: 'border-sky-300/80 bg-sky-950/70 text-sky-200',
    accent: '#7DD3FC',
  },
  Champion: {
    pill: 'border-rose-400/80 bg-rose-950/70 text-rose-200',
    accent: '#FB7185',
  },
};

function TierCrest({ tier, color }: { tier: EloTier; color: string }) {
  if (tier === 'Champion') {
    return (
      <svg viewBox="0 0 16 16" className="h-3 w-3 shrink-0" aria-hidden="true" fill={color}>
        <path d="M2 12L3.5 5L6.5 8L8 3.5L9.5 8L12.5 5L14 12H2ZM2.5 13H13.5V14.5H2.5V13Z" />
      </svg>
    );
  }
  if (tier === 'Diamond' || tier === 'Platinum') {
    return (
      <svg viewBox="0 0 16 16" className="h-3 w-3 shrink-0" aria-hidden="true" fill={color}>
        <path d="M4.5 2.5H11.5L14.5 6L8 14L1.5 6L4.5 2.5Z" />
      </svg>
    );
  }
  if (tier === 'Gold') {
    return (
      <svg viewBox="0 0 16 16" className="h-3 w-3 shrink-0" aria-hidden="true" fill={color}>
        <path d="M8 1.5L9.9 5.5L14.3 6.1L11.1 9.2L11.9 13.5L8 11.4L4.1 13.5L4.9 9.2L1.7 6.1L6.1 5.5L8 1.5Z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 16 16" className="h-3 w-3 shrink-0" aria-hidden="true" fill={color}>
      <path d="M8 1.5L13.5 4V8.5C13.5 11.5 11 13.6 8 14.7C5 13.6 2.5 11.5 2.5 8.5V4L8 1.5Z" />
    </svg>
  );
}

export function TierBadge({ tier }: { tier: EloTier }) {
  const style = TIER_STYLES[tier];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider shadow-sm ${style.pill}`}
    >
      <TierCrest tier={tier} color={style.accent} />
      <span>{tier}</span>
    </span>
  );
}
