import type { Metadata } from 'next';
import { SeoLandingShell } from '../../components/seo/SeoLandingShell';
import {
  COUNTRY_QUEST_FAQS,
  buildBreadcrumbSchema,
  buildFaqSchema,
  getSiteUrl,
} from '../../shared/seo';

const siteUrl = getSiteUrl();

export const metadata: Metadata = {
  title: 'Frequently Asked Questions — Country Quest',
  description:
    'Answers to common questions about Country Quest: how to play Flag Roulette, Country Hangman, and Border Battle, Elo rankings, Country Ranking Charts, and mobile support.',
  alternates: { canonical: '/faq' },
  openGraph: {
    title: 'FAQ | Country Quest Geography Games',
    description:
      'Direct answers on rules, scoring, free access, mobile support, AI opponents, and geography data accuracy.',
    url: `${siteUrl}/faq`,
  },
};

export default function FaqPage() {
  return (
    <SeoLandingShell
      breadcrumbs={[
        { label: 'Home', href: '/' },
        { label: 'FAQ', href: '/faq' },
      ]}
      eyebrow="Help Center & Direct Answers"
      title="Country Quest — Frequently Asked Questions"
      lead="Clear answers covering how every geography mode works, how scores and Elo ratings are calculated, and how the Country Ranking Chart compares nations."
      imageSrc="/art/daily-globe.svg"
      imageAlt="Country Quest FAQ globe mascot"
      primaryCta={{ label: 'Play Free Now', href: '/play', icon: 'online' }}
      secondaryCta={{ label: 'See Detailed Rules', href: '/how-to-play' }}
      sections={[
        {
          heading: 'Getting Started Without an Account',
          body: 'Use Quick Play on any match page with just a display name. Your browser detects or lets you choose your national flag cleanly so you can jump straight into live battles.',
        },
        {
          heading: 'Fair Play & Connection Recovery',
          body: 'Brief network drops during a live match trigger a 15-second reconnection window while restoring your private board state cleanly.',
        },
      ]}
      faqs={COUNTRY_QUEST_FAQS}
      schemas={[
        buildBreadcrumbSchema([
          { name: 'Home', url: siteUrl },
          { name: 'FAQ', url: `${siteUrl}/faq` },
        ]),
        buildFaqSchema(COUNTRY_QUEST_FAQS),
      ]}
    />
  );
}
