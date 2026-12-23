import Link from 'next/link';
import { LivePlayersBadge } from '@/components/ui/LivePlayersBadge';
import { ReturningUserBanner } from '@/components/ui/ReturningUserBanner';
import { PixelIcon } from '@/components/ui/PixelIcon';
import {
  buildOrganizationSchema,
  buildVideoGameSchema,
  buildWebSiteSchema,
  getSiteUrl,
} from '@/shared/seo';

const actions = [
  ['play', 'swords', 'Play Online'],
  ['play-ai', 'bot', 'Play vs AI'],
  ['daily', 'daily', 'Daily Challenge'],
] as const;

export default function MainMenu() {
  const siteUrl = getSiteUrl();
  const schemas = [
    buildWebSiteSchema(siteUrl),
    buildOrganizationSchema(siteUrl),
    buildVideoGameSchema({
      siteUrl,
      name: 'Country Quest — Country Clash',
      description:
        'Free real-time 1v1 multiplayer and solo geography puzzle game featuring Flag Roulette, Country Hangman, and Border Battle.',
      url: siteUrl,
    }),
  ];

  return (
    <>
      {schemas.map((schema, idx) => (
        <script
          key={idx}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
        />
      ))}

      <div className="title-screen">
        <h1>
          <img
            src="/title.svg"
            alt="Country Quest — Country Clash Geography Game"
            fetchPriority="high"
            width="630"
            height="290"
          />
        </h1>
        <LivePlayersBadge />
        <ReturningUserBanner />
        <nav aria-label="Play" className="game-actions">
          {actions.map(([href, icon, label]) => (
            <Link key={href} className={'arcade ' + icon} href={'/' + href}>
              <PixelIcon name={icon} />
              {label}
              <i />
            </Link>
          ))}
        </nav>

        <section
          aria-label="Geography Game Overview"
          className="mt-4 mx-auto max-w-2xl px-4 text-center space-y-2"
        >
          <p className="text-xs sm:text-sm text-slate-300/90 leading-relaxed">
            Test your world knowledge across 194 sovereign countries in{' '}
            <Link href="/flag-quiz" className="text-sky-300 underline decoration-sky-500/40 hover:text-sky-200">
              Flag Roulette
            </Link>
            ,{' '}
            <Link href="/country-quiz" className="text-sky-300 underline decoration-sky-500/40 hover:text-sky-200">
              Country Hangman
            </Link>
            , and{' '}
            <Link href="/map-quiz" className="text-sky-300 underline decoration-sky-500/40 hover:text-sky-200">
              Border Battle
            </Link>
            — or check the{' '}
            <Link href="/leaderboard?period=countries" className="text-amber-300 underline decoration-amber-500/40 hover:text-amber-200">
              Country Ranking Chart
            </Link>
            .
          </p>
        </section>
      </div>
    </>
  );
}
