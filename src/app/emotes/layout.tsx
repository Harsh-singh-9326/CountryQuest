import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Globi Emotes',
  robots: { index: false, follow: false },
};

export default function EmotesNoIndexLayout({ children }: { children: ReactNode }) {
  return children;
}
