import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Connection Error',
  robots: { index: false, follow: false },
};

export default function ConnectionErrorNoIndexLayout({ children }: { children: ReactNode }) {
  return children;
}
