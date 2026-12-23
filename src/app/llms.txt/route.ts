import { NextResponse } from 'next/server';
import { getSiteUrl } from '../../shared/seo';

export async function GET() {
  const siteUrl = getSiteUrl();
  const body = `# Country Quest (Country Clash)

> Free real-time multiplayer and solo geography puzzle platform built with interactive MapLibre GL JS world maps, Natural Earth silhouettes, and 194 sovereign national flags.

## Game Modes
- **Flag Roulette** (${siteUrl}/flag-quiz): Identify a country from its national flag on an interactive world map.
- **Country Hangman** (${siteUrl}/country-quiz): Simultaneous hidden country name guessing race across 194 sovereign states.
- **Border Battle** (${siteUrl}/map-quiz): Match a Natural Earth geographic silhouette to one of four randomized national flags.
- **Daily Geography Challenge** (${siteUrl}/daily-challenge): One global solo challenge every UTC day.

## Key Information
- Playable free in mobile and desktop browsers without signup (${siteUrl}/play, ${siteUrl}/play-ai).
- Authoritative server-side scoring: 100 base points + 20 first-correct bonus + up to 30 speed bonus.
- Separate Global Elo ratings, Country Ranking Chart (${siteUrl}/leaderboard), and unranked AI training bots.

## Documentation & Guides
- [All Geography Games](${siteUrl}/games)
- [How to Play & Scoring](${siteUrl}/how-to-play)
- [Frequently Asked Questions](${siteUrl}/faq)
- [About & Data Policy](${siteUrl}/about)
`;

  return new NextResponse(body, {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
