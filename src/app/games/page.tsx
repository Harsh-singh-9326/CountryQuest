import type { Metadata } from 'next';
import { SeoLandingShell } from '../../components/seo/SeoLandingShell';
import {
  buildBreadcrumbSchema,
  buildVideoGameSchema,
  getSiteUrl,
} from '../../shared/seo';

const siteUrl = getSiteUrl();

export const metadata: Metadata = {
  title: 'All Free Geography Games — Flag, Map & Country Quizzes',
  description:
    'Play all Country Quest geography games online for free: Flag Roulette map quiz, Country Hangman word puzzle, Border Battle silhouettes, and Daily Challenges.',
  alternates: { canonical: '/games' },
  openGraph: {
    title: 'All Free Geography Games | Country Quest',
    description:
      'Compete 1v1 online or vs AI in Flag Roulette, Country Hangman, Border Battle, and the Daily Geography Challenge.',
    url: `${siteUrl}/games`,
  },
};

export default function GamesHubPage() {
  return (
    <SeoLandingShell
      breadcrumbs={[
        { label: 'Home', href: '/' },
        { label: 'Geography Games', href: '/games' },
      ]}
      eyebrow="Free Geography Game Modes"
      title="Country Quest Geography Games"
      lead="Choose how you want to test your world knowledge: duel opponents live across 194 sovereign countries, challenge 24 adaptive AI bots from Easy to Expert, or play the global UTC Daily Challenge."
      imageSrc="/art/daily-globe.svg"
      imageAlt="Country Quest world geography game modes illustration"
      primaryCta={{ label: 'Play 1v1 Online Free', href: '/play', icon: 'online' }}
      secondaryCta={{ label: 'Practice vs AI Bots', href: '/play-ai' }}
      sections={[
        {
          heading: '1. Flag Roulette — Interactive World Map Quiz',
          body: 'See a national flag and pinpoint the matching sovereign state on a live MapLibre GL JS world map with pan, zoom, and accessible country search.',
          bullets: [
            '100 base points + 20 first-correct bonus + up to 30 speed bonus',
            'Interactive border highlighting and touch controls on mobile',
            'Works seamlessly even without WebGL using the built-in country selector',
          ],
        },
        {
          heading: '2. Country Hangman — Hidden Country Word Race',
          body: 'Both challengers start on independent boards to uncover the same hidden country name using letter picks or a confident full-name solve.',
          bullets: [
            '+10 points per unique correct letter revealed together',
            '+50 solve bonus plus +20 first-to-complete and up to +30 remaining-time bonus',
            'Supports multi-word names, spaces, hyphens, and accepted aliases',
          ],
        },
        {
          heading: '3. Border Battle — Geographic Silhouette Quiz',
          body: 'Analyze a Natural Earth country outline and select the matching national flag from four randomized candidates before your rival locks in.',
          bullets: [
            'Authentic Natural Earth boundaries with zero answer leakage in payloads',
            'Fast keyboard (1–4) and mobile tap controls',
            'Identical randomized choices sent simultaneously to both players',
          ],
        },
        {
          heading: '4. Country Ranking Chart & Elo Leaderboards',
          body: 'Every player carries a national flag. Track individual Global, Weekly, and Monthly Elo standings alongside the live Country Ranking Chart.',
          bullets: [
            'Aggregated nation Elo averages, total wins, win %, and accuracy',
            'Strict Elo isolation between ranked human matches and AI practice',
            'Shareable 1200×630 scorecards for social posts',
          ],
        },
      ]}
      schemas={[
        buildBreadcrumbSchema([
          { name: 'Home', url: siteUrl },
          { name: 'Geography Games', url: `${siteUrl}/games` },
        ]),
        buildVideoGameSchema({
          siteUrl,
          name: 'Country Quest — Online Geography Games',
          description:
            'Multiplayer and solo online geography puzzle collection featuring Flag Roulette, Country Hangman, and Border Battle.',
          url: `${siteUrl}/games`,
        }),
      ]}
    />
  );
}
