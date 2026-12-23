import type { Metadata } from 'next';
import '@fontsource/jersey-10/latin-400.css';
import '@fontsource-variable/nunito';
import { Effects } from '../components/providers/Effects';
import type { ReactNode } from 'react';
import { ConnectionBanner } from '../components/layout/ConnectionBanner';
import { FooterNav } from '../components/layout/FooterNav';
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
    images: [{ url: '/og-card.png', width: 1200, height: 630, alt: 'Country Quest — Country Clash' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Country Quest — Free Geography Games, Flag Quizzes & Map Puzzles',
    description:
      'Compete head-to-head in real-time 1v1 geography battles across Flag Roulette, Country Hangman, and Border Battle.',
    images: ['/og-card.png'],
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
                <FooterNav />
              </div>
            </SocketProvider>
          </Effects>
        </AuthProvider>
      </body>
    </html>
  );
}
