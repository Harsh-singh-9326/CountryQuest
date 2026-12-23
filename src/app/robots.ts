import type { MetadataRoute } from 'next';
import { getSiteUrl } from '../shared/seo';

const PUBLIC_ALLOW = [
  '/',
  '/games',
  '/flag-quiz',
  '/country-quiz',
  '/map-quiz',
  '/daily-challenge',
  '/how-to-play',
  '/about',
  '/faq',
  '/privacy',
  '/terms',
  '/leaderboard',
  '/leaderboard/global',
  '/leaderboard/weekly',
  '/leaderboard/monthly',
  '/share',
  '/og-card.png',
  '/api/og',
  '/flags/',
  '/art/',
  '/avatars/',
  '/geo/',
  '/llms.txt',
];

const PRIVATE_DISALLOW = [
  '/api/',
  '/auth/',
  '/match/',
  '/matchmaking',
  '/play',
  '/play-ai',
  '/dashboard',
  '/history',
  '/ai-history',
  '/profile',
  '/settings',
  '/emotes',
  '/connection-error',
];

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl();

  return {
    rules: [
      {
        userAgent: '*',
        allow: PUBLIC_ALLOW,
        disallow: PRIVATE_DISALLOW,
      },
      {
        userAgent: 'OAI-SearchBot',
        allow: PUBLIC_ALLOW,
        disallow: PRIVATE_DISALLOW,
      },
      {
        userAgent: 'ChatGPT-User',
        allow: PUBLIC_ALLOW,
        disallow: PRIVATE_DISALLOW,
      },
      {
        userAgent: 'PerplexityBot',
        allow: PUBLIC_ALLOW,
        disallow: PRIVATE_DISALLOW,
      },
      {
        userAgent: 'Twitterbot',
        allow: ['/', '/share', '/og-card.png', '/api/og', '/flags/', '/art/', '/avatars/', '/emotes/'],
      },
      {
        userAgent: 'GPTBot',
        disallow: '/',
      },
      {
        userAgent: 'Google-Extended',
        disallow: '/',
      },
      {
        userAgent: 'CCBot',
        disallow: '/',
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
