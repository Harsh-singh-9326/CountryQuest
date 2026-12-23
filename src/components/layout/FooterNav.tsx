'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const HIDDEN_PREFIXES = ['/match', '/play', '/play-ai', '/matchmaking', '/daily'];

export function FooterNav() {
  const pathname = usePathname() || '/';
  if (HIDDEN_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) {
    return null;
  }

  return (
    <footer className="border-t border-[#1d2944]/70 bg-[#080d18]/80 px-4 py-2 text-[11px] text-slate-400">
      <div className="mx-auto max-w-6xl flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <span className="font-semibold text-slate-400">Country Quest</span>
        <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Link href="/games" className="hover:text-white">Games</Link>
          <Link href="/flag-quiz" className="hover:text-white">Flag Quiz</Link>
          <Link href="/country-quiz" className="hover:text-white">Country Quiz</Link>
          <Link href="/map-quiz" className="hover:text-white">Map Quiz</Link>
          <Link href="/leaderboard?period=countries" className="hover:text-white">Country Chart</Link>
          <Link href="/how-to-play" className="hover:text-white">Rules</Link>
          <Link href="/faq" className="hover:text-white">FAQ</Link>
          <Link href="/about" className="hover:text-white">About</Link>
          <Link href="/privacy" className="hover:text-white">Privacy</Link>
        </nav>
      </div>
    </footer>
  );
}
