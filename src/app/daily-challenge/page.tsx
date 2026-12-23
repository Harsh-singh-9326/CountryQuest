import type { Metadata } from 'next';
import { SeoLandingShell } from '../../components/seo/SeoLandingShell';
import { buildBreadcrumbSchema, buildVideoGameSchema, getSiteUrl } from '../../shared/seo';

const siteUrl = getSiteUrl();

export const metadata: Metadata = {
  title: 'Daily Geography Challenge — Global 24-Hour Country Puzzle',
  description:
    'Tackle today’s global Country Quest Daily Challenge. One curated country puzzle per UTC day with speed scoring, live daily leaderboard, and shareable X cards.',
  alternates: { canonical: '/daily-challenge' },
  openGraph: {
    title: 'Daily Geography Challenge | Country Quest',
    description:
      'Compete on the daily UTC speed leaderboard with a fresh flag, silhouette, or hidden country puzzle every day.',
    url: `${siteUrl}/daily-challenge`,
  },
};

export default function DailyChallengeLandingPage() {
  return (
    <SeoLandingShell
      breadcrumbs={[
        { label: 'Home', href: '/' },
        { label: 'Daily Challenge', href: '/daily-challenge' },
      ]}
      eyebrow="Updated Every Day at 00:00 UTC"
      title="Daily Geography Challenge"
      lead="Every player around the world gets the exact same country challenge each UTC day—rotating between Flag Roulette, Border Battle, and Country Hangman. Lock your best time in one attempt."
      imageSrc="/art/daily-globe.svg"
      imageAlt="Daily Geography Challenge globe illustration"
      primaryCta={{ label: 'Play Today’s Daily Challenge', href: '/daily', icon: 'daily' }}
      secondaryCta={{ label: 'View Country Ranking Chart', href: '/leaderboard?period=countries' }}
      sections={[
        {
          heading: 'How Daily Speed Scoring Works',
          body: 'Your response clock is anchored server-side via a signed HMAC challenge token when your browser loads today’s puzzle—preventing clock spoofing and replay.',
          bullets: [
            '100 base points + up to 30 speed bonus (max 130 points)',
            'One official submission per player per UTC day',
            'Instant comparison on the global Daily Challenge table',
          ],
        },
        {
          heading: 'Share Your Daily Result',
          body: 'After locking in your guess, generate a downloadable 1200×630 PNG scorecard or share your streak cleanly within X’s 280-character limit.',
          bullets: [
            'Never spoils today’s country in shared URLs or leaderboard rows',
            'Works on desktop and mobile without signup',
            'Automatic flag attribution tied to your profile or quick-play country',
          ],
        },
      ]}
      schemas={[
        buildBreadcrumbSchema([
          { name: 'Home', url: siteUrl },
          { name: 'Daily Challenge', url: `${siteUrl}/daily-challenge` },
        ]),
        buildVideoGameSchema({
          siteUrl,
          name: 'Country Quest Daily Geography Challenge',
          description:
            'Daily 24-hour global geography puzzle rotating across flags, world map locations, and borders.',
          url: `${siteUrl}/daily-challenge`,
          image: `${siteUrl}/art/daily-globe.svg`,
        }),
      ]}
    />
  );
}
