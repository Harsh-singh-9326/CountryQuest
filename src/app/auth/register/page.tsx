'use client';

import { UserPlus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useAuth } from '../../../components/providers/AuthProvider';

const AVATARS = [
  '/avatars/globe.svg',
  '/avatars/compass.svg',
  '/avatars/atlas.svg',
  '/avatars/peak.svg',
  '/avatars/ocean.svg',
  '/avatars/meridian.svg',
];

export default function RegisterPage() {
  const { register } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [avatarUrl, setAvatarUrl] = useState(AVATARS[0]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const res = await register({ email, username, password, avatarUrl });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.error ?? 'Registration failed');
      return;
    }
    router.push('/dashboard');
  };

  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <div className="rounded-2xl border border-[#25334F] bg-[#11192B] p-6 sm:p-8 space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Create your player account</h1>
          <p className="mt-1 text-sm text-slate-400">
            Start at 1000 Elo and climb from Bronze to Champion.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-2">
              Choose Avatar
            </label>
            <div className="flex items-center gap-2.5">
              {AVATARS.map((av) => (
                <button
                  key={av}
                  type="button"
                  onClick={() => setAvatarUrl(av)}
                  className={`rounded-xl border p-1 transition-all ${
                    avatarUrl === av
                      ? 'border-blue-500 bg-blue-500/20 ring-2 ring-blue-500/40'
                      : 'border-[#25334F] bg-[#0B111E] hover:border-slate-500'
                  }`}
                >
                  <img src={av} alt="Avatar option" className="h-9 w-9 rounded-lg" />
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Username
            </label>
            <input
              type="text"
              required
              pattern="^[a-zA-Z0-9_]{3,20}$"
              title="3-20 characters: letters, numbers, and underscores only"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="cartographer_99"
              className="w-full rounded-lg border border-[#25334F] bg-[#0B111E] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-lg border border-[#25334F] bg-[#0B111E] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Password (8+ characters)
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              className="w-full rounded-lg border border-[#25334F] bg-[#0B111E] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
          >
            <UserPlus className="h-4 w-4" />
            {submitting ? 'Creating account...' : 'Register & Enter Arena'}
          </button>
        </form>

        <p className="text-center text-xs text-slate-400">
          Already have an account?{' '}
          <Link href="/auth/login" className="font-medium text-blue-400 hover:text-blue-300">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
