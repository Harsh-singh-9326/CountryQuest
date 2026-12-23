import type { Metadata } from 'next';
import '@fontsource/jersey-10/latin-400.css';
import '@fontsource-variable/nunito';
import Link from 'next/link';
import { Effects } from '../components/providers/Effects';
import type { ReactNode } from 'react';
import { ConnectionBanner } from '../components/layout/ConnectionBanner';
import { Navbar } from '../components/layout/Navbar';
import { AuthProvider } from '../components/providers/AuthProvider';
import { SocketProvider } from '../components/providers/SocketProvider';
import { getSiteUrl } from '../shared/seo';
import './globals.css';

const appBaseUrl = getSiteUrl();

export const metadata: Metadata = {
  metadataBase: new URL(appBaseUrl),
  title: {
    default: 'Country Quest — Free Geography Games, Flag Quizzes & Map Puzzles',
    template: '%s | Country Quest',
  },
  description:
    'Test your geography knowledge with Country Quest (Country Clash). Guess countries, identify world flags, explore interactive maps, and challenge players or AI bots.',
  alternates: { canonical: '/' },
  verification: {
    google: [
      'u67iQHOZkcklD5-lhtoszjKWtwPE_q25eE5zimrXzNo',
      'qBUTewOyD4xZqyLMXCLhC7cdBtaCE50fiQgNjnPD7Rc',
    ],
  },
  openGraph: {
    title: 'Country Quest — Free Geography Games, Flag Quizzes & Map Puzzles',
    description:
      'Compete head-to-head in real-time 1v1 geography battles across Flag Roulette, Country Hangman, and Border Battle.',
    type: 'website',
    url: appBaseUrl,
    images: [{ url: '/api/og', width: 1200, height: 630, alt: 'Country Quest — Country Clash' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Country Quest — Free Geography Games, Flag Quizzes & Map Puzzles',
    description:
      'Compete head-to-head in real-time 1v1 geography battles across Flag Roulette, Country Hangman, and Border Battle.',
    images: ['/api/og'],
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#0B111E] text-slate-100 font-sans selection:bg-blue-500/30 selection:text-white">
        <AuthProvider>
          <Effects>
            <SocketProvider>
              <div className="shell">
                <Navbar />
                <ConnectionBanner />
                <main className="flex-1">{children}</main>
                <footer className="border-t border-[#1d2944] bg-[#080d18]/90 px-4 py-4 text-xs text-slate-400">
                  <div className="mx-auto max-w-6xl flex flex-wrap items-center justify-between gap-3">
                    <span className="font-semibold text-slate-300">
                      Country Quest · Country Clash
                    </span>
                    <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                      <Link href="/games" className="hover:text-white">Games</Link>
                      <Link href="/flag-quiz" className="hover:text-white">Flag Quiz</Link>
                      <Link href="/country-quiz" className="hover:text-white">Country Quiz</Link>
                      <Link href="/map-quiz" className="hover:text-white">Map Quiz</Link>
                      <Link href="/daily-challenge" className="hover:text-white">Daily Challenge</Link>
                      <Link href="/leaderboard?period=countries" className="hover:text-white">Country Rankings</Link>
                      <Link href="/how-to-play" className="hover:text-white">How to Play</Link>
                      <Link href="/faq" className="hover:text-white">FAQ</Link>
                      <Link href="/about" className="hover:text-white">About</Link>
                      <Link href="/privacy" className="hover:text-white">Privacy</Link>
                      <Link href="/terms" className="hover:text-white">Terms</Link>
                    </nav>
                  </div>
                </footer>
              </div>
            </SocketProvider>
          </Effects>
        </AuthProvider>
      </body>
    </html>
  );
}
