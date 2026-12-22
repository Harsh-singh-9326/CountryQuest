import type { Metadata } from 'next';
import '@fontsource/jersey-10/latin-400.css';
import '@fontsource-variable/nunito';
import { Effects } from '../components/providers/Effects';
import type { ReactNode } from 'react';
import { ConnectionBanner } from '../components/layout/ConnectionBanner';
import { Navbar } from '../components/layout/Navbar';
import { AuthProvider } from '../components/providers/AuthProvider';
import { SocketProvider } from '../components/providers/SocketProvider';
import './globals.css';

export const metadata: Metadata = {
  title: 'Country Clash — Real-Time 1v1 Geography Battle',
  description:
    'Compete head-to-head in real-time 1v1 geography battles across Flag Roulette, Country Hangman, and Border Battle.',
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
              </div>
            </SocketProvider>
          </Effects>
        </AuthProvider>
      </body>
    </html>
  );
}
