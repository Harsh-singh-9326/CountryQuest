import type { MetadataRoute } from 'next';
import { getSiteUrl } from '../shared/seo';

export default function sitemap(): MetadataRoute.Sitemap {
  const siteUrl = getSiteUrl();
  const lastModified = new Date('2026-12-23T00:00:00.000Z');

  const routes: Array<{
    path: string;
    changeFrequency: MetadataRoute.Sitemap[number]['changeFrequency'];
    priority: number;
  }> = [
    { path: '', changeFrequency: 'daily', priority: 1.0 },
    { path: '/games', changeFrequency: 'weekly', priority: 0.9 },
    { path: '/flag-quiz', changeFrequency: 'weekly', priority: 0.9 },
    { path: '/country-quiz', changeFrequency: 'weekly', priority: 0.9 },
    { path: '/map-quiz', changeFrequency: 'weekly', priority: 0.9 },
    { path: '/daily-challenge', changeFrequency: 'daily', priority: 0.85 },
    { path: '/how-to-play', changeFrequency: 'monthly', priority: 0.8 },
    { path: '/faq', changeFrequency: 'monthly', priority: 0.8 },
    { path: '/about', changeFrequency: 'monthly', priority: 0.7 },
    { path: '/leaderboard', changeFrequency: 'hourly', priority: 0.75 },
    { path: '/leaderboard/global', changeFrequency: 'hourly', priority: 0.7 },
    { path: '/leaderboard/weekly', changeFrequency: 'daily', priority: 0.65 },
    { path: '/leaderboard/monthly', changeFrequency: 'daily', priority: 0.65 },
    { path: '/privacy', changeFrequency: 'yearly', priority: 0.3 },
    { path: '/terms', changeFrequency: 'yearly', priority: 0.3 },
  ];

  return routes.map((route) => ({
    url: `${siteUrl}${route.path || '/'}`,
    lastModified,
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));
}
