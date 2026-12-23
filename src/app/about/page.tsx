import type { Metadata } from 'next';
import { SeoLandingShell } from '../../components/seo/SeoLandingShell';
import {
  buildBreadcrumbSchema,
  buildOrganizationSchema,
  getSiteUrl,
} from '../../shared/seo';

const siteUrl = getSiteUrl();

export const metadata: Metadata = {
  title: 'About Country Quest — Fair Geography Duels & Natural Earth Data',
  description:
    'Learn about Country Quest (Country Clash): open Natural Earth geographic datasets, 194 sovereign national flags, server-authoritative anti-cheat design, and Globi.',
  alternates: { canonical: '/about' },
  openGraph: {
    title: 'About Country Quest | Country Clash',
    description:
      'Built for fast, fair geography learning with real boundaries, accurate SVG flags, and live Elo competition.',
    url: `${siteUrl}/about`,
  },
};

export default function AboutPage() {
  return (
    <SeoLandingShell
      breadcrumbs={[
        { label: 'Home', href: '/' },
        { label: 'About', href: '/about' },
      ]}
      eyebrow="Platform & Geographic Standards"
      title="About Country Quest"
      lead="Country Quest (featuring Country Clash) turns world maps, sovereign flags, and country outlines into fast five-round puzzles built for desktop and mobile browsers."
      imageSrc="/art/mode-border-battle.svg"
      imageAlt="Country Quest geographic border accuracy artwork"
      primaryCta={{ label: 'Play Free Now', href: '/play', icon: 'online' }}
      secondaryCta={{ label: 'Read the FAQ', href: '/faq' }}
      sections={[
        {
          heading: 'Verified Flags & Natural Earth Boundaries',
          body: 'Our geographic catalog pairs crisp local SVG flags across 194 sovereign countries with Natural Earth GeoJSON boundaries and curated alternative accepted country names.',
          bullets: [
            'Explicit sovereignty classification—territories are never silently mislabeled',
            'Zero stretched flags (`object-contain`) and zero missing SVG files',
            'Fallback non-WebGL selector guarantees every browser can complete matches',
          ],
        },
        {
          heading: 'Fair Authoritative Match Architecture',
          body: 'Matches run on a dedicated Socket.IO authoritative game server so answers, hidden Hangman country names, countdown clocks, and scores stay protected from client tampering.',
          bullets: [
            'Hidden answers stripped from initial payloads in all three modes',
            'HMAC-signed session cookies & Daily Challenge start tokens',
            'Strict Elo separation between ranked duels and AI practice matches',
          ],
        },
      ]}
      schemas={[
        buildBreadcrumbSchema([
          { name: 'Home', url: siteUrl },
          { name: 'About', url: `${siteUrl}/about` },
        ]),
        buildOrganizationSchema(siteUrl),
      ]}
    />
  );
}
