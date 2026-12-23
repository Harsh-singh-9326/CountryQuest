import type { Metadata } from 'next';
import { SeoLandingShell } from '../../components/seo/SeoLandingShell';
import { buildBreadcrumbSchema, getSiteUrl } from '../../shared/seo';

const siteUrl = getSiteUrl();

export const metadata: Metadata = {
  title: 'Privacy Policy — Country Quest',
  description:
    'Privacy policy for Country Quest (Country Clash): session cookies, display names, country flag detection, leaderboard storage, and user control.',
  alternates: { canonical: '/privacy' },
};

export default function PrivacyPage() {
  return (
    <SeoLandingShell
      breadcrumbs={[
        { label: 'Home', href: '/' },
        { label: 'Privacy Policy', href: '/privacy' },
      ]}
      eyebrow="Legal & Privacy"
      title="Country Quest Privacy Policy"
      lead="Country Quest minimizes personal data collection so players can compete with only a chosen display name and country flag."
      imageSrc="/art/daily-globe.svg"
      imageAlt="Country Quest privacy overview"
      primaryCta={{ label: 'Return to Game', href: '/play', icon: 'online' }}
      secondaryCta={{ label: 'Manage Profile Settings', href: '/settings' }}
      sections={[
        {
          heading: 'Data We Store',
          body: 'We store only what is needed to run multiplayer duels and persistent rankings: your chosen display name, selected avatar, optional country flag, Elo/match statistics, and customized emote deck.',
          bullets: [
            'Guest play requires no email address or password',
            'HTTP-only signed session cookies (`cc_session`) maintain login state securely',
            'Match answers are recorded strictly to prevent replay and render match reviews',
          ],
        },
        {
          heading: 'Country Flag Detection & Controls',
          body: 'When creating a quick-play session, Country Quest may infer an initial country flag from standard request headers or browser timezone. You can change your country flag or avatar anytime in Settings.',
          bullets: [
            'Private API routes send `Cache-Control: no-store, private` headers',
            'No third-party ad trackers or invasive behavioral profiling scripts are loaded',
            'Session credentials and database secrets remain strictly server-side',
          ],
        },
      ]}
      schemas={[
        buildBreadcrumbSchema([
          { name: 'Home', url: siteUrl },
          { name: 'Privacy Policy', url: `${siteUrl}/privacy` },
        ]),
      ]}
    />
  );
}
