import { Compass } from 'lucide-react';
import Link from 'next/link';

export default function NotFoundPage() {
  return (
    <div className="mx-auto max-w-lg px-4 py-20 text-center space-y-5">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#25334F] bg-[#11192B] text-blue-400">
        <Compass className="h-7 w-7" />
      </div>
      <h1 className="text-3xl font-bold text-white">404 — Territory Uncharted</h1>
      <p className="text-sm text-slate-400">
        The page or match route you requested does not exist.
      </p>
      <div className="flex justify-center gap-3">
        <Link
          href="/"
          className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500"
        >
          Return Home
        </Link>
        <Link
          href="/play"
          className="rounded-lg border border-[#25334F] bg-[#11192B] px-5 py-2.5 text-sm font-medium text-slate-200 hover:bg-[#182238]"
        >
          Play Online
        </Link>
      </div>
    </div>
  );
}
