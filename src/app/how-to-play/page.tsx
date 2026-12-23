import type { Metadata } from 'next';
import { SeoLandingShell } from '../../components/seo/SeoLandingShell';
import { buildBreadcrumbSchema, getSiteUrl } from '../../shared/seo';

const siteUrl = getSiteUrl();

export const metadata: Metadata = {
  title: 'How to Play Country Quest — Rules, Scoring & Elo Tiers',
  description:
    'Learn how to play Country Quest (Country Clash): five-round duels across Flag Roulette, Country Hangman, and Border Battle, speed bonuses, tie-breakers, and Elo tiers.',
  alternates: { canonical: '/how-to-play' },
  openGraph: {
    title: 'How to Play Country Quest | Rules & Scoring Guide',
    description:
      'Step-by-step guide to scoring points, unlocking Globi emotes, climbing Elo tiers, and reading the Country Ranking Chart.',
    url: `${siteUrl}/how-to-play`,
  },
};

export default function HowToPlayPage() {
  return (
    <SeoLandingShell
      breadcrumbs={[
        { label: 'Home', href: '/' },
        { label: 'How to Play', href: '/how-to-play' },
      ]}
      eyebrow="Player Guide & Scoring Rules"
      title="How to Play Country Quest"
      lead="Every match plays across five synchronized challenges with server-owned clocks and instant visual answer reveals. Start in seconds with a display name—no signup required."
      imageSrc="/art/mode-flag-roulette.svg"
      imageAlt="How to play Country Quest illustration"
      primaryCta={{ label: 'Jump Into a Match', href: '/play', icon: 'online' }}
      secondaryCta={{ label: 'Explore Game Modes', href: '/games' }}
      sections={[
        {
          heading: '1. Match Lifecycle & Readiness',
          body: 'Before any timer begins, your browser decodes the challenge flag and prepares the map (`round:prepare` -> `round:ready` -> `round:start`) so slow connections never lose countdown seconds to loading.',
          bullets: [
            '5 rounds per match in Flag Roulette, Country Hangman, or Border Battle',
            '20-second round clock in map/flag modes with clear yellow and red urgency cues',
            'Clock freezes immediately once you lock your guess',
          ],
        },
        {
          heading: '2. Scoring, Speed Bonuses & Tie-Breakers',
          body: 'Both players can earn credit in the same round. Correct answers award 100 base points plus first-correct (+20) and response-speed (+5 to +30) bonuses.',
          bullets: [
            '0–2s: +30 speed bonus • 3–5s: +25 • 6–10s: +15 • 11–15s: +10 • 16–20s: +5',
            'Hangman: +10 per unique matching letter, +50 completion bonus, up to +30 time bonus',
            'Tie-breakers: Most rounds won -> Total score -> Lower cumulative correct time',
          ],
        },
        {
          heading: '3. Competitive Elo Tiers & Country Rankings',
          body: 'Online 1v1 duels update your lifetime Elo rating from 1000 upward through Bronze, Silver, Gold, Platinum, Diamond, and Champion tiers—while also feeding your country on the Country Ranking Chart.',
          bullets: [
            'Silver (1100+) • Gold (1300+) • Platinum (1500+) • Diamond (1700+) • Champion (1900+)',
            'Practice freely in Play Against AI without risking human Elo',
            'Weekly and Monthly leaderboards reset cleanly by UTC calendar period',
          ],
        },
        {
          heading: '4. Keyboard, Touch & Accessibility Controls',
          body: 'Play smoothly on phones, tablets, or desktops with full keyboard shortcuts and non-WebGL map fallbacks.',
          bullets: [
            'Border Battle hotkeys: keys 1–4 select a flag candidate directly',
            'Country Hangman: type on your hardware keyboard or tap on-screen keys',
            'Flag Roulette: pan/zoom MapLibre world map or use the searchable country list',
          ],
        },
      ]}
      schemas={[
        buildBreadcrumbSchema([
          { name: 'Home', url: siteUrl },
          { name: 'How to Play', url: `${siteUrl}/how-to-play` },
        ]),
      ]}
    />
  );
}
