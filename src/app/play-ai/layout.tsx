import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Play Against AI',
  robots: { index: false, follow: false },
};

export default function PlayAiNoIndexLayout({ children }: { children: ReactNode }) {
  return children;
}
