import { ArrowRight, Bot, Calendar, Compass, HelpCircle, Swords } from 'lucide-react';
import Link from 'next/link';
import type { FaqEntry } from '../../shared/seo';

export interface SeoSectionBlock {
  heading: string;
  body: string;
  bullets?: string[];
}

interface SeoLandingShellProps {
  breadcrumbs: Array<{ label: string; href: string }>;
  eyebrow: string;
  title: string;
  lead: string;
  imageSrc: string;
  imageAlt: string;
  primaryCta: { label: string; href: string; icon?: 'online' | 'ai' | 'daily' };
  secondaryCta?: { label: string; href: string };
  sections: SeoSectionBlock[];
  faqs?: FaqEntry[];
  schemas?: Record<string, unknown>[];
}

const RELATED_PAGES = [
  { href: '/games', label: 'All Geography Games', desc: 'Compare every mode & format' },
  { href: '/flag-quiz', label: 'Flag Quiz (Flag Roulette)', desc: 'Match 194 flags on a live map' },
  { href: '/country-quiz', label: 'Country Quiz (Hangman)', desc: 'Speed word-guessing race' },
  { href: '/map-quiz', label: 'Map & Border Quiz', desc: 'Identify country silhouettes' },
  { href: '/daily-challenge', label: 'Daily Challenge', desc: 'Global UTC daily puzzle' },
  { href: '/how-to-play', label: 'How to Play', desc: 'Rules, scoring & Elo tiers' },
];

export function SeoLandingShell({
  breadcrumbs,
  eyebrow,
  title,
  lead,
  imageSrc,
  imageAlt,
  primaryCta,
  secondaryCta,
  sections,
  faqs,
  schemas = [],
}: SeoLandingShellProps) {
  return (
    <article className="mx-auto max-w-5xl px-4 sm:px-6 py-8 sm:py-10 space-y-8">
      {schemas.map((schema, idx) => (
        <script
          key={idx}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }}
        />
      ))}

      {/* Breadcrumbs */}
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
        {breadcrumbs.map((crumb, idx) => {
          const isLast = idx === breadcrumbs.length - 1;
          return (
            <span key={crumb.href} className="inline-flex items-center gap-2">
              {idx > 0 && <span aria-hidden="true">/</span>}
              {isLast ? (
                <span className="text-slate-200 font-medium">{crumb.label}</span>
              ) : (
                <Link href={crumb.href} className="hover:text-white transition-colors">
                  {crumb.label}
                </Link>
              )}
            </span>
          );
        })}
      </nav>

      {/* Hero Section */}
      <header className="rounded-2xl border border-[#25334F] bg-[#11192B] p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="space-y-4 max-w-2xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/35 bg-blue-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-blue-300">
            <Compass className="h-3.5 w-3.5" />
            {eyebrow}
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            {title}
          </h1>
          <p className="text-sm sm:text-base text-slate-300 leading-relaxed">{lead}</p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              href={primaryCta.href}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 transition-colors"
            >
              {primaryCta.icon === 'ai' ? (
                <Bot className="h-4 w-4" />
              ) : primaryCta.icon === 'daily' ? (
                <Calendar className="h-4 w-4" />
              ) : (
                <Swords className="h-4 w-4" />
              )}
              {primaryCta.label}
              <ArrowRight className="h-4 w-4" />
            </Link>

            {secondaryCta && (
              <Link
                href={secondaryCta.href}
                className="inline-flex items-center gap-2 rounded-lg border border-[#25334F] bg-[#182238] px-5 py-2.5 text-sm font-medium text-slate-200 hover:bg-[#22304d] transition-colors"
              >
                {secondaryCta.label}
              </Link>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-[#25334F] bg-[#0B111E] p-3 self-center md:self-auto shrink-0">
          <img
            src={imageSrc}
            alt={imageAlt}
            width={180}
            height={126}
            className="h-28 w-40 sm:h-32 sm:w-44 object-contain"
          />
        </div>
      </header>

      {/* Structured Guide / Educational Sections */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {sections.map((section) => (
          <section
            key={section.heading}
            className="rounded-xl border border-[#25334F] bg-[#11192B] p-5 space-y-2.5"
          >
            <h2 className="text-lg font-bold text-white">{section.heading}</h2>
            <p className="text-sm text-slate-300 leading-relaxed">{section.body}</p>
            {section.bullets && section.bullets.length > 0 && (
              <ul className="space-y-1.5 pt-1 text-sm text-slate-300 list-disc pl-5">
                {section.bullets.map((bullet) => (
                  <li key={bullet}>{bullet}</li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>

      {/* Visible AEO FAQ Section */}
      {faqs && faqs.length > 0 && (
        <section className="rounded-2xl border border-[#25334F] bg-[#11192B] p-6 space-y-4">
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <HelpCircle className="h-5 w-5 text-amber-400" />
            Common Questions
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {faqs.map((faq) => (
              <div
                key={faq.question}
                className="rounded-xl border border-[#25334F] bg-[#0B111E] p-4 space-y-1.5"
              >
                <h3 className="text-sm font-bold text-white">{faq.question}</h3>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{faq.answer}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Internal Discovery Links */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
          Explore Country Quest Geography Modes
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {RELATED_PAGES.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-xl border border-[#25334F] bg-[#11192B] px-4 py-3 hover:border-blue-500/60 transition-colors"
            >
              <div className="text-sm font-semibold text-white">{item.label}</div>
              <div className="text-xs text-slate-400 mt-0.5">{item.desc}</div>
            </Link>
          ))}
        </div>
      </section>
    </article>
  );
}
