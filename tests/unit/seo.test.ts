import { describe, expect, it } from 'vitest';
import robots from '../../src/app/robots.js';
import sitemap from '../../src/app/sitemap.js';
import {
  COUNTRY_QUEST_FAQS,
  buildBreadcrumbSchema,
  buildFaqSchema,
  buildOrganizationSchema,
  buildVideoGameSchema,
  buildWebSiteSchema,
  getSiteUrl,
} from '../../src/shared/seo.js';

describe('SEO, AEO & GEO Architecture', () => {
  it('generates valid robots directives separating search bots from model training crawlers', () => {
    const cfg = robots();
    const rules = Array.isArray(cfg.rules) ? cfg.rules : [cfg.rules];
    const searchBot = rules.find((r) => r.userAgent === 'OAI-SearchBot');
    const gptBot = rules.find((r) => r.userAgent === 'GPTBot');
    const googleExt = rules.find((r) => r.userAgent === 'Google-Extended');

    expect(searchBot?.allow).toContain('/flag-quiz');
    expect(searchBot?.disallow).toContain('/api/');
    expect(gptBot?.disallow).toBe('/');
    expect(googleExt?.disallow).toBe('/');
    expect(cfg.sitemap).toMatch(/\/sitemap\.xml$/);
  });

  it('publishes sitemap entries for indexable game landing pages only', () => {
    const entries = sitemap();
    const urls = entries.map((e) => e.url);

    expect(urls.some((u) => u.endsWith('/games'))).toBe(true);
    expect(urls.some((u) => u.endsWith('/flag-quiz'))).toBe(true);
    expect(urls.some((u) => u.endsWith('/country-quiz'))).toBe(true);
    expect(urls.some((u) => u.endsWith('/map-quiz'))).toBe(true);
    expect(urls.some((u) => u.endsWith('/daily-challenge'))).toBe(true);
    expect(urls.some((u) => u.endsWith('/how-to-play'))).toBe(true);
    expect(urls.some((u) => u.endsWith('/faq'))).toBe(true);
    expect(urls.some((u) => u.includes('/match/') || u.includes('/auth/'))).toBe(false);
  });

  it('builds consistent Schema.org JSON-LD matching visible FAQs', () => {
    const siteUrl = getSiteUrl();
    const faqSchema = buildFaqSchema(COUNTRY_QUEST_FAQS);
    const gameSchema = buildVideoGameSchema({
      siteUrl,
      name: 'Country Quest',
      description: 'Free geography games',
      url: `${siteUrl}/games`,
    });
    const breadcrumbSchema = buildBreadcrumbSchema([
      { name: 'Home', url: siteUrl },
      { name: 'Games', url: `${siteUrl}/games` },
    ]);

    expect(buildOrganizationSchema(siteUrl)['@type']).toBe('Organization');
    expect(buildWebSiteSchema(siteUrl)['@type']).toBe('WebSite');
    expect(gameSchema['@type']).toBe('VideoGame');
    expect(gameSchema.isAccessibleForFree).toBe(true);
    expect(breadcrumbSchema.itemListElement).toHaveLength(2);
    expect(faqSchema.mainEntity).toHaveLength(COUNTRY_QUEST_FAQS.length);
  });
});
