export function getSiteUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    'http://localhost:3100';
  return raw.replace(/\/+$/, '');
}

export interface FaqEntry {
  question: string;
  answer: string;
}

export const COUNTRY_QUEST_FAQS: FaqEntry[] = [
  {
    question: 'What is Country Quest (Country Clash)?',
    answer:
      'Country Quest (featuring Country Clash) is a free real-time multiplayer and solo geography puzzle game where players identify countries across three modes: Flag Roulette, Country Hangman, and Border Battle, plus a Daily Geography Challenge.',
  },
  {
    question: 'How do you play Country Quest?',
    answer:
      'Enter a display name in Quick Play (no signup or password required), pick Play Online, Play Against AI, or Daily Challenge, and compete across five timed rounds. Faster accurate answers earn up to 150 points per round (100 base points, +20 first-correct bonus, and up to +30 speed bonus).',
  },
  {
    question: 'Is Country Quest free to play?',
    answer:
      'Yes. All core modes—Flag Roulette, Country Hangman, Border Battle, Play vs AI, the Daily Challenge, Ranked Leaderboards, and all Globi in-match emotes—are free to play directly in your browser.',
  },
  {
    question: 'Can I play Country Quest on mobile?',
    answer:
      'Yes. The interactive world map, Hangman keyboard, Border Battle flag grid, Country Ranking Chart, and leaderboards are responsive across mobile browsers, tablets, and desktops.',
  },
  {
    question: 'What are the three game modes?',
    answer:
      'Flag Roulette challenges you to pinpoint a country on a MapLibre GL JS world map from its national flag. Country Hangman is a simultaneous word-guessing race with +10 points per unique letter and +50 for solving. Border Battle shows a geographic silhouette alongside four national flag choices.',
  },
  {
    question: 'How does the Country Ranking Chart work?',
    answer:
      'Players represent their nation with a national flag. The Country Ranking Chart aggregates active players by country to compare average Elo rating, total match wins, win percentage, and round accuracy.',
  },
  {
    question: 'Do AI practice matches affect competitive human Elo rankings?',
    answer:
      'No. Unranked Play Against AI matches use a separate AI match history and statistics ledger so solo practice against Easy, Medium, Hard, or Expert bots never inflates global human Elo ratings.',
  },
  {
    question: 'How are disputed territories handled?',
    answer:
      'Country Quest uses Natural Earth geographic boundaries for sovereign states and documents special regions transparently under an explicit geography content policy without silently conflating non-sovereign territories.',
  },
];

export function buildOrganizationSchema(siteUrl: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'Country Quest',
    alternateName: 'Country Clash',
    url: siteUrl,
    logo: `${siteUrl}/art/daily-globe.svg`,
  };
}

export function buildWebSiteSchema(siteUrl: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'Country Quest — Country Clash',
    url: siteUrl,
    description:
      'Free online geography games, real-time 1v1 flag quizzes, interactive world map puzzles, country Hangman, and daily challenges.',
    inLanguage: 'en',
  };
}

export function buildVideoGameSchema(params: {
  siteUrl: string;
  name: string;
  description: string;
  url: string;
  image?: string;
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'VideoGame',
    name: params.name,
    description: params.description,
    url: params.url,
    image: params.image ?? `${params.siteUrl}/og-card.png`,
    genre: ['Puzzle', 'Educational', 'Trivia', 'Geography'],
    gamePlatform: ['Web Browser', 'Mobile Web'],
    applicationCategory: 'GameApplication',
    operatingSystem: 'Any',
    playMode: ['SinglePlayer', 'MultiPlayer'],
    isAccessibleForFree: true,
    inLanguage: 'en',
    publisher: {
      '@type': 'Organization',
      name: 'Country Quest',
      url: params.siteUrl,
    },
  };
}

export function buildBreadcrumbSchema(items: Array<{ name: string; url: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

export function buildFaqSchema(faqs: FaqEntry[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: faq.answer,
      },
    })),
  };
}
