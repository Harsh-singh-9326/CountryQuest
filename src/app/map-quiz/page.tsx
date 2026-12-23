import type { Metadata } from 'next';
import { SeoLandingShell } from '../../components/seo/SeoLandingShell';
import {
  buildBreadcrumbSchema,
  buildFaqSchema,
  buildVideoGameSchema,
  getSiteUrl,
} from '../../shared/seo';

const siteUrl = getSiteUrl();

const MAP_FAQS = [
  {
    question: 'What geographic data powers Border Battle map silhouettes?',
    answer:
      'Every country silhouette is generated directly from Natural Earth boundary geometry, normalized cleanly with clear coastline and border contours for both desktop and mobile screens.',
  },
  {
    question: 'Can opponents inspect the correct answer in browser devtools?',
    answer:
      'No. Silhouettes strip all country identifiers and properties on the server, and the four national flag choices use randomized opaque UUIDs mapped exclusively in server memory.',
  },
];

export const metadata: Metadata = {
  title: 'World Map & Border Silhouette Quiz — Border Battle',
  description:
    'Recognize countries by their real geographic border outline and match them to one of four national flags in Border Battle.',
  alternates: { canonical: '/map-quiz' },
  openGraph: {
    title: 'World Map & Border Silhouette Quiz | Country Quest',
    description:
      'Match Natural Earth country silhouettes to randomized national flags in fast 20-second rounds.',
    url: `${siteUrl}/map-quiz`,
  },
};

export default function MapQuizPage() {
  return (
    <SeoLandingShell
      breadcrumbs={[
        { label: 'Home', href: '/' },
        { label: 'Games', href: '/games' },
        { label: 'Map & Border Quiz', href: '/map-quiz' },
      ]}
      eyebrow="Border Battle Mode"
      title="Interactive World Map & Country Silhouette Quiz"
      lead="Sharpen your visual geography skills by identifying nations purely from their borders. Spot peninsulas, archipelagos, and landlocked contours faster than your opponent."
      imageSrc="/art/mode-border-battle.svg"
      imageAlt="Border Battle world map silhouette quiz artwork"
      primaryCta={{ label: 'Play Border Battle', href: '/play', icon: 'online' }}
      secondaryCta={{ label: 'Try AI Border Battle', href: '/play-ai' }}
      sections={[
        {
          heading: 'Real Natural Earth Borders Without Distortion',
          body: 'Border Battle renders accurate coastline and frontier silhouettes directly from curated Natural Earth GeoJSON geometry without country labels or hints.',
          bullets: [
            'Four randomized national flag choices per round (hotkeys 1–4 or tap)',
            'Balanced distractor generation ensures clear, unambiguous choices',
            'Pairs seamlessly with Flag Roulette interactive MapLibre GL JS world maps',
          ],
        },
        {
          heading: 'Built for Mobile & Fast Competitive Duels',
          body: 'Large touch targets, crisp flag containers (`object-contain`), and immediate lock confirmation keep duels responsive even on narrow phone viewports.',
          bullets: [
            '100 base points + 20 first-correct + up to 30 speed bonus',
            'Authoritative server deadlines protect against client timer drift',
            'Full round-by-round flag and country review at match end',
          ],
        },
      ]}
      faqs={MAP_FAQS}
      schemas={[
        buildBreadcrumbSchema([
          { name: 'Home', url: siteUrl },
          { name: 'Games', url: `${siteUrl}/games` },
          { name: 'Map & Border Quiz', url: `${siteUrl}/map-quiz` },
        ]),
        buildVideoGameSchema({
          siteUrl,
          name: 'Border Battle — Country Silhouette Quiz',
          description:
            'Identify sovereign countries from Natural Earth geographic silhouettes and match them to national flags.',
          url: `${siteUrl}/map-quiz`,
          image: `${siteUrl}/art/mode-border-battle.svg`,
        }),
        buildFaqSchema(MAP_FAQS),
      ]}
    />
  );
}
