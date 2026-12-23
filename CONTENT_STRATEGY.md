# Content & AEO/GEO Strategy — Country Quest

## Editorial & Educational Approach
Every indexable route exists to answer a specific player or learner need with accurate geographic rules—never thin doorway duplication.

1. **Game Mode Guides** (`/flag-quiz`, `/country-quiz`, `/map-quiz`):
   - Explain mechanics clearly (interactive map pinpointing vs independent Hangman boards vs Natural Earth silhouette matching).
   - Provide honest scoring tables (100 base + 20 first + up to 30 speed bonus) matching `src/shared/scoring.ts`.
   - Embed Schema.org `VideoGame`, `BreadcrumbList`, and visible Q&A `FAQPage` markup.
2. **Direct Answer & Generative Discovery (AEO/GEO)**:
   - `/faq` and `/how-to-play` use concise natural-language question headings directly answering "What is Country Quest?", "How do you play?", "Is it free?", "Does it work on mobile?", "How does the Country Ranking Chart work?", and "How are disputed territories handled?".
   - `/llms.txt` offers a structured Markdown overview referencing canonical public pages and geographic policy (`docs/GEOGRAPHY_POLICY.md`).
3. **Crawler Differentiation (`/robots.txt`)**:
   - Allows traditional search bots (`Googlebot`, `Bingbot`, `*`) and search-retrieval agents (`OAI-SearchBot`, `ChatGPT-User`, `PerplexityBot`) across public content pages and SVG/Geo assets.
   - Disallows private/auth/match URLs and blocks model-training scrapers (`GPTBot`, `Google-Extended`, `CCBot`) per Section 7 policy.
4. **Geographic Integrity**:
   - Backed by 194 sovereign country entries with validated SVG flags (`public/flags/*.svg`), Natural Earth silhouettes, and explicit territory/disputed-region documentation rather than mass-generated thin country pages.
