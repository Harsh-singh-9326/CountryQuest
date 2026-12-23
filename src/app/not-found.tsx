import Link from 'next/link';

export default function NotFoundPage() {
  return (
    <div className="mx-auto max-w-lg px-4 py-16 text-center space-y-5">
      <div className="rounded-2xl border border-[#25334F] bg-[#11192B] p-8 space-y-5">
        <img
          src="/art/uncharted-404.svg"
          alt="Globi looking at an uncharted map"
          className="mx-auto h-36 w-auto"
        />
        <h1 className="text-3xl font-bold text-white">404 — Territory Uncharted</h1>
        <p className="text-sm text-slate-300">
          Globi checked the compass, and this coordinate does not exist in Country Clash.
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-1">
          <Link
            href="/"
            className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500"
          >
            Return Home
          </Link>
          <Link
            href="/play"
            className="rounded-lg border border-[#25334F] bg-[#182238] px-5 py-2.5 text-sm font-medium text-slate-200 hover:bg-[#22304d]"
          >
            Play Online
          </Link>
        </div>
      </div>
    </div>
  );
}
