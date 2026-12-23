import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'AI Match History',
  robots: { index: false, follow: false },
};

export default function AiHistoryNoIndexLayout({ children }: { children: ReactNode }) {
  return children;
}
