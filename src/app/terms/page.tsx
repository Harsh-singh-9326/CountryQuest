import type { Metadata } from 'next';
import { SeoLandingShell } from '../../components/seo/SeoLandingShell';
import { buildBreadcrumbSchema, getSiteUrl } from '../../shared/seo';

const siteUrl = getSiteUrl();

export const metadata: Metadata = {
  title: 'Terms of Use — Country Quest',
  description:
    'Terms of use and fair-play guidelines for Country Quest (Country Clash) multiplayer and solo geography games.',
  alternates: { canonical: '/terms' },
};

export default function TermsPage() {
  return (
    <SeoLandingShell
      breadcrumbs={[
        { label: 'Home', href: '/' },
        { label: 'Terms of Use', href: '/terms' },
      ]}
      eyebrow="Legal & Fair Play"
      title="Country Quest Terms of Use"
      lead="By playing Country Quest (Country Clash), you agree to abide by fair competitive conduct and respect all players."
      imageSrc="/art/mode-border-battle.svg"
      imageAlt="Country Quest terms of use artwork"
      primaryCta={{ label: 'Return Home', href: '/', icon: 'online' }}
      secondaryCta={{ label: 'Read How to Play', href: '/how-to-play' }}
      sections={[
        {
          heading: 'Fair Competitive Play',
          body: 'All scoring, timers, and answer validation run on the authoritative game server. Automated scripts, API flooding, replay tampering, or abusive usernames are prohibited and subject to rate limiting or removal.',
        },
        {
          heading: 'Availability & Geographic Data',
          body: 'Country Quest is provided free as an interactive educational game using Natural Earth boundaries and sovereign national flags. AI opponents are clearly marked as unranked practice when selected via Play Against AI.',
        },
      ]}
      schemas={[
        buildBreadcrumbSchema([
          { name: 'Home', url: siteUrl },
          { name: 'Terms of Use', url: `${siteUrl}/terms` },
        ]),
      ]}
    />
  );
}
