import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import { Swords, Trophy } from 'lucide-react';

type SearchParamsInput = Promise<Record<string, string | string[] | undefined>>;

function buildOgQuery(raw: Record<string, string | string[] | undefined>): string {
  const qp = new URLSearchParams();
  for (const [k, v] of Object.entries(raw)) {
    const val = Array.isArray(v) ? v[0] : v;
    if (val) qp.set(k, val);
  }
  return qp.toString();
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: SearchParamsInput;
}): Promise<Metadata> {
  const resolved = await searchParams;
  const hdrs = await headers();
  const host = hdrs.get('x-forwarded-host') ?? hdrs.get('host') ?? '';
  const proto = hdrs.get('x-forwarded-proto') ?? 'https';
  const configuredBase = process.env.NEXT_PUBLIC_APP_URL;
  const origin =
    host && (!configuredBase || configuredBase.includes('localhost'))
      ? `${proto}://${host}`
      : configuredBase || 'http://localhost:8080';

  const qs = buildOgQuery(resolved);
  const ogImageUrl = qs ? `${origin}/api/og?${qs}` : `${origin}/og-card.png`;
  const type = Array.isArray(resolved.type) ? resolved.type[0] : resolved.type;
  const me = (Array.isArray(resolved.me) ? resolved.me[0] : resolved.me) ?? 'Player';
  const status = (Array.isArray(resolved.status) ? resolved.status[0] : resolved.status) ?? 'WIN';
  const opp = (Array.isArray(resolved.opp) ? resolved.opp[0] : resolved.opp) ?? 'Opponent';
  const rank = Array.isArray(resolved.rank) ? resolved.rank[0] : resolved.rank;

  const title =
    type === 'match'
      ? `[${status}] ${me} vs ${opp} — Country Clash`
      : type === 'rank'
        ? `${me}${rank ? ` (Rank #${rank})` : ''} — Country Clash`
        : 'Country Clash — Real-Time 1v1 Geography Battle';

  const description =
    'Challenge friends or live rivals in Flag Roulette, Country Hangman, and Border Battle — no signup needed.';

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'website',
      images: [{ url: ogImageUrl, width: 1200, height: 630, alt: title }],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [ogImageUrl],
    },
  };
}

export default async function ShareCardPage({
  searchParams,
}: {
  searchParams: SearchParamsInput;
}) {
  const resolved = await searchParams;
  const qs = buildOgQuery(resolved);
  const ogImageUrl = qs ? `/api/og?${qs}` : '/og-card.png';

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 space-y-6 text-center">
      <div className="space-y-2">
        <p className="text-xs font-extrabold uppercase tracking-widest text-amber-300">
          Country Clash Share Card
        </p>
        <h1 className="text-3xl font-bold text-white">Challenge the World Map</h1>
      </div>

      <div className="overflow-hidden rounded-2xl border-2 border-[#25334F] bg-[#11192B] shadow-2xl">
        <img
          src={ogImageUrl}
          alt="Country Clash Match Card"
          className="w-full h-auto block"
        />
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/play"
          className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-6 py-3 text-sm font-extrabold text-slate-950 hover:bg-amber-300"
        >
          <Swords className="h-4 w-4" />
          Play 1v1 Live Now
        </Link>
        <Link
          href="/leaderboard"
          className="inline-flex items-center gap-2 rounded-xl border border-[#25334F] bg-[#182238] px-5 py-3 text-sm font-bold text-slate-100 hover:bg-[#22304d]"
        >
          <Trophy className="h-4 w-4 text-amber-400" />
          View Leaderboard
        </Link>
      </div>
    </div>
  );
}
