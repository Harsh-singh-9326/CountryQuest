import type { Metadata } from 'next';
import { SeoLandingShell } from '../../components/seo/SeoLandingShell';
import {
  buildBreadcrumbSchema,
  buildFaqSchema,
  buildVideoGameSchema,
  getSiteUrl,
} from '../../shared/seo';

const siteUrl = getSiteUrl();

const FLAG_FAQS = [
  {
    question: 'How does the Flag Roulette flag quiz work?',
    answer:
      'Every round displays one of 194 sovereign national flags. Players locate and lock that country on the interactive world map before the 20-second round clock runs out.',
  },
  {
    question: 'Can I play the country flag quiz without an account?',
    answer:
      'Yes. Enter any display name in Quick Play to launch live Flag Roulette duels or solo AI battles immediately with no password or email signup.',
  },
];

export const metadata: Metadata = {
  title: 'Flag Quiz Online — Guess the Country by Its Flag',
  description:
    'Identify world flags on a live interactive map in Flag Roulette. Play free 1v1 flag quiz battles against real players or AI opponents across 194 countries.',
  alternates: { canonical: '/flag-quiz' },
  openGraph: {
    title: 'Flag Quiz Online — Guess the Country by Its Flag | Country Quest',
    description:
      'Test your flag recognition across 194 nations with real-time map selection and speed bonuses.',
    url: `${siteUrl}/flag-quiz`,
  },
};

export default function FlagQuizPage() {
  return (
    <SeoLandingShell
      breadcrumbs={[
        { label: 'Home', href: '/' },
        { label: 'Games', href: '/games' },
        { label: 'Flag Quiz', href: '/flag-quiz' },
      ]}
      eyebrow="Flag Roulette Mode"
      title="Country Flag Quiz & World Map Pinpoint Game"
      lead="How many national flags can you locate without labels? Flag Roulette pairs high-resolution SVG flags from 194 sovereign countries with an interactive world map and server-verified speed bonuses."
      imageSrc="/art/mode-flag-roulette.svg"
      imageAlt="Flag Roulette geography flag quiz artwork"
      primaryCta={{ label: 'Play Flag Roulette Online', href: '/play', icon: 'online' }}
      secondaryCta={{ label: 'Practice Flags vs AI', href: '/play-ai' }}
      sections={[
        {
          heading: 'Learn World Flags by Geography, Not Just Multiple Choice',
          body: 'Instead of guessing from four random buttons, Flag Roulette asks you to actually find the nation on a zoomable, pannable world map. Associating flag colors and emblems with continents builds lasting memory.',
          bullets: [
            'Covers all 194 sovereign UN-recognized states in the curated dataset',
            'Hover highlights and selected territory indicators on desktop and touch',
            'Keyboard-accessible country selector fallback when WebGL is disabled',
          ],
        },
        {
          heading: 'Fair Scoring & Speed Bonuses',
          body: 'Each match consists of five synchronized rounds timed by the authoritative server so both players receive the challenge only after flag images decode.',
          bullets: [
            '+100 base points for selecting the matching sovereign country',
            '+20 first-correct bonus plus up to +30 speed bonus (0–20s)',
            'Clear emerald vs rose map reveal between rounds showing both picks',
          ],
        },
      ]}
      faqs={FLAG_FAQS}
      schemas={[
        buildBreadcrumbSchema([
          { name: 'Home', url: siteUrl },
          { name: 'Games', url: `${siteUrl}/games` },
          { name: 'Flag Quiz', url: `${siteUrl}/flag-quiz` },
        ]),
        buildVideoGameSchema({
          siteUrl,
          name: 'Flag Roulette — Country Flag Quiz',
          description:
            'Real-time country flag identification game using an interactive MapLibre GL JS world map.',
          url: `${siteUrl}/flag-quiz`,
          image: `${siteUrl}/art/mode-flag-roulette.svg`,
        }),
        buildFaqSchema(FLAG_FAQS),
      ]}
    />
  );
}
