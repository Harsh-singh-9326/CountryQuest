# SEO, AEO & GEO Architecture — Country Quest

## Crawlability & Discovery Endpoints
- **`/robots.txt`** (`src/app/robots.ts`): Allows public game/guide pages and public SVG/Geo assets; blocks private/session URLs (`/api/`, `/match/`, `/matchmaking`, `/play`, `/play-ai`, `/dashboard`, `/history`, `/ai-history`, `/profile`, `/settings`, `/emotes`, `/auth/`), permits `OAI-SearchBot`, `ChatGPT-User`, and `PerplexityBot`, and disallows training crawlers (`GPTBot`, `Google-Extended`, `CCBot`).
- **`/sitemap.xml`** (`src/app/sitemap.ts`): Lists 15 indexable canonical routes (`/`, `/games`, `/flag-quiz`, `/country-quiz`, `/map-quiz`, `/daily-challenge`, `/how-to-play`, `/faq`, `/about`, `/leaderboard`, `/leaderboard/global`, `/leaderboard/weekly`, `/leaderboard/monthly`, `/privacy`, `/terms`).
- **`/llms.txt`** (`src/app/llms.txt/route.ts`): Concise factual Markdown directory for AI answer engines.
- **Noindex Session Layouts**: Interactive client-only/session routes export `robots: { index: false, follow: false }` so thin auth/matchmaking shells never pollute search indexes.

## Server-Side Rendering & Schema Markup
- Dedicated SSR landing routes built with `SeoLandingShell` (`src/components/seo/SeoLandingShell.tsx`) render complete `<h1>`–`<h3>` content, breadcrumbs, mode artwork, and CTAs directly in initial HTML without requiring client JS execution.
- JSON-LD helpers (`src/shared/seo.ts`) generate Schema.org `Organization`, `WebSite`, `VideoGame`, `BreadcrumbList`, and visible `FAQPage` blocks without fabricated reviews, ratings, or download counts.

## Core Web Vitals & Social Discovery
- Self-hosted `@fontsource/jersey-10` & `@fontsource-variable/nunito` fonts avoid third-party font stalls.
- Immutable caching headers (`max-age=31536000, immutable`) on `/flags/*`, `/art/*`, `/avatars/*`, `/emotes/*`.
- Dynamic 1200×630 PNG social cards (`/api/og`, `/share`) paired with `X_URL_RESERVED_CHARS` Twitter/X limit compliance and 1-click clipboard PNG copy.
