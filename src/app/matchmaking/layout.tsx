import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Matchmaking Queue',
  robots: { index: false, follow: false },
};

export default function MatchmakingNoIndexLayout({ children }: { children: ReactNode }) {
  return children;
}
