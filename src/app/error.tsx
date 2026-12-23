'use client';

import { RefreshCw } from 'lucide-react';
import Link from 'next/link';

export default function GlobalErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto max-w-lg px-4 py-16 text-center">
      <div className="rounded-2xl border border-rose-500/40 bg-[#11192B] p-8 space-y-5">
        <img
          src="/art/signal-lost.svg"
          alt="Globi repairing signal"
          className="mx-auto h-32 w-auto"
        />
        <h1 className="text-2xl font-bold text-white">Navigation Hiccup</h1>
        <p className="text-sm text-slate-300">
          {error.message || 'An unexpected application error occurred.'}
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={reset}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500"
          >
            <RefreshCw className="h-4 w-4" />
            Try Again
          </button>
          <Link
            href="/"
            className="rounded-lg border border-[#25334F] bg-[#182238] px-5 py-2.5 text-sm font-medium text-slate-200"
          >
            Main Menu
          </Link>
        </div>
      </div>
    </div>
  );
}
