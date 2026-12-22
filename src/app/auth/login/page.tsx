'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { QuickPlayCard } from '../../../components/auth/QuickPlayCard';
import { useAuth } from '../../../components/providers/AuthProvider';

export default function LoginPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  if (loading) return null;

  if (user) {
    return (
      <div className="mx-auto max-w-md px-4 py-14 text-center space-y-4">
        <h1 className="text-2xl font-bold text-white">Ready to Play, {user.username}</h1>
        <p className="text-sm text-slate-300">No signup needed — your profile is active.</p>
        <div className="flex justify-center gap-3">
          <Link href="/play" className="mini">
            Play Online
          </Link>
          <Link href="/play-ai" className="mini">
            Play vs AI
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl px-4 py-14 space-y-5">
      <div className="text-center space-y-2">
        <h1 className="text-2xl font-bold text-white">Jump Straight Into Country Clash</h1>
        <p className="text-sm text-slate-300">
          No signup or password required — enter a display name and flag to play immediately.
        </p>
      </div>
      <QuickPlayCard
        title="Play as a guest"
        subtitle="Pick your name and flag — no account needed."
        ctaLabel="Enter Arena"
        onSuccess={() => router.push('/play')}
      />
    </div>
  );
}
