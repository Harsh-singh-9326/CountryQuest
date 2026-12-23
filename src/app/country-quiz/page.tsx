import type { Metadata } from 'next';
import { SeoLandingShell } from '../../components/seo/SeoLandingShell';
import {
  buildBreadcrumbSchema,
  buildFaqSchema,
  buildVideoGameSchema,
  getSiteUrl,
} from '../../shared/seo';

const siteUrl = getSiteUrl();

const COUNTRY_FAQS = [
  {
    question: 'How is Country Hangman scored?',
    answer:
      'Every unique correct letter awards +10 points (all repeated occurrences reveal together). Completing or solving the full country name adds +50 points, plus +20 for finishing first and up to +30 remaining-time bonus.',
  },
  {
    question: 'Are multi-word country names and aliases accepted?',
    answer:
      'Yes. Spaces, hyphens, and punctuation stay clearly visible on blank slots, and full-name solves accept official names as well as common recognized aliases validated on the server.',
  },
];

export const metadata: Metadata = {
  title: 'Country Guessing Game Online — Country Hangman',
  description:
    'Guess hidden country names faster than your opponent in Country Hangman. Simultaneous letter boards, full-name solve bonuses, and 194 sovereign countries.',
  alternates: { canonical: '/country-quiz' },
  openGraph: {
    title: 'Country Guessing Game Online — Country Hangman | Country Quest',
    description:
      'Race head-to-head on independent boards to solve hidden countries by letter frequency or full-name solve.',
    url: `${siteUrl}/country-quiz`,
  },
};

export default function CountryQuizPage() {
  return (
    <SeoLandingShell
      breadcrumbs={[
        { label: 'Home', href: '/' },
        { label: 'Games', href: '/games' },
        { label: 'Country Quiz', href: '/country-quiz' },
      ]}
      eyebrow="Country Hangman Mode"
      title="Country Guessing Game — Live Country Hangman"
      lead="Race simultaneously on independent Hangman boards to deduce hidden country names across every continent. Build letter clues safely or take a high-reward leap with a full-name solve."
      imageSrc="/art/mode-country-hangman.svg"
      imageAlt="Country Hangman geography word puzzle artwork"
      primaryCta={{ label: 'Play Country Hangman', href: '/play', icon: 'online' }}
      secondaryCta={{ label: 'Train vs AI Bots', href: '/play-ai' }}
      sections={[
        {
          heading: 'Simultaneous Independent Boards',
          body: 'Unlike turn-based Hangman, both competitors receive the same hidden pattern and race independently in real time. Your letter guesses stay private while progress stays synchronized.',
          bullets: [
            'Desktop physical keyboard support + responsive mobile touch keys',
            'Proportional starter letters keep long country names engaging',
            'Hidden country names are never exposed in client network payloads before round end',
          ],
        },
        {
          heading: 'Strategy & Scoring Breakdown',
          body: 'Smart vowel coverage reveals structure quickly, while recognizing distinctive endings unlocks early +50 solve bonuses and remaining-time multipliers.',
          bullets: [
            '+10 per unique matching letter (zero points for repeats or misses)',
            '+50 completion bonus for solving or uncovering all letters',
            'First-to-complete (+20) and remaining-time bonus (up to +30)',
          ],
        },
      ]}
      faqs={COUNTRY_FAQS}
      schemas={[
        buildBreadcrumbSchema([
          { name: 'Home', url: siteUrl },
          { name: 'Games', url: `${siteUrl}/games` },
          { name: 'Country Quiz', url: `${siteUrl}/country-quiz` },
        ]),
        buildVideoGameSchema({
          siteUrl,
          name: 'Country Hangman — Country Guessing Game',
          description:
            'Simultaneous multiplayer country word-guessing puzzle across 194 sovereign countries.',
          url: `${siteUrl}/country-quiz`,
          image: `${siteUrl}/art/mode-country-hangman.svg`,
        }),
        buildFaqSchema(COUNTRY_FAQS),
      ]}
    />
  );
}
