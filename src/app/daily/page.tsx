'use client';

import { Calendar, CheckCircle2, Lock, Send, Trophy, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { CountrySilhouette } from '../../components/game/CountrySilhouette';
import { WorldMapPicker } from '../../components/game/WorldMapPicker';
import { useAuth } from '../../components/providers/AuthProvider';
import { ShareOnXButton } from '../../components/ui/ShareOnXButton';
import { GAME_MODE_META } from '../../shared/constants';
import { buildDailyShareText } from '../../shared/share';
import type { GameMode, SilhouetteGeometry } from '../../shared/types';

interface DailyResponse {
  challengeId: string;
  challengeDate: string;
  mode: GameMode;
  payload: {
    mode: GameMode;
    flagUrl?: string;
    pattern?: string[];
    wordLengths?: number[];
    silhouette?: SilhouetteGeometry;
    choices?: Array<{ choiceId: string; flagUrl: string }>;
  };
  startToken: string | null;
  attempt: {
    isCorrect: boolean;
    score: number;
    responseTimeMs: number;
    submittedAnswer: string | null;
  } | null;
  revealedCountry: {
    iso3: string;
    iso2: string;
    name: string;
    flagUrl: string;
    region: string;
  } | null;
  leaderboard: Array<{
    id: string;
    username?: string;
    avatarUrl?: string;
    score: number;
    isCorrect: boolean;
    responseTimeMs: number;
  }>;
}

export default function DailyChallengePage() {
  const { user } = useAuth();
  const [data, setData] = useState<DailyResponse | null>(null);
  const [selectedIso3, setSelectedIso3] = useState<string | null>(null);
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [hangmanGuess, setHangmanGuess] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDaily = () => {
    fetch('/api/daily', { cache: 'no-store' })
      .then((res) => res.json())
      .then((d: DailyResponse) => setData(d));
  };

  useEffect(() => {
    loadDaily();
  }, [user?.id]);

  const submitDaily = async (answer: string) => {
    if (!data?.startToken || submitting) return;
    setSubmitting(true);
    setError(null);
    const res = await fetch('/api/daily', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ answer, startToken: data.startToken }),
    });
    const out = await res.json();
    setSubmitting(false);
    if (!res.ok) {
      setError(out.error || 'Submission failed');
      return;
    }
    setData((prev) =>
      prev
        ? {
            ...prev,
            attempt: out.attempt,
            revealedCountry: out.revealedCountry,
            leaderboard: out.leaderboard,
            startToken: null,
          }
        : prev
    );
  };

  if (!data) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12 text-sm text-slate-400">
        Loading today&apos;s Daily Challenge...
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-400">
            <Calendar className="h-4 w-4" /> Daily Challenge • {data.challengeDate} UTC
          </div>
          <h1 className="mt-1 text-2xl font-bold text-white">
            {GAME_MODE_META[data.mode].label}
          </h1>
        </div>

        {!user && (
          <Link
            href="/auth/login"
            className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white"
          >
            Sign in to record your score
          </Link>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-4">
          {data.attempt && data.revealedCountry && (
            <div className="rounded-xl border border-[#25334F] bg-[#11192B] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <img
                  src={data.revealedCountry.flagUrl}
                  alt={data.revealedCountry.name}
                  className="h-14 w-20 rounded border border-[#25334F] object-cover"
                />
                <div>
                  <div className="flex items-center gap-2 text-sm font-semibold">
                    {data.attempt.isCorrect ? (
                      <span className="inline-flex items-center gap-1 text-emerald-400">
                        <CheckCircle2 className="h-4 w-4" /> Solved!
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-rose-400">
                        <XCircle className="h-4 w-4" /> Incorrect
                      </span>
                    )}
                  </div>
                  <div className="text-xl font-bold text-white">
                    {data.revealedCountry.name}
                  </div>
                  <div className="text-xs text-slate-400">
                    {data.revealedCountry.region} •{' '}
                    {(data.attempt.responseTimeMs / 1000).toFixed(2)}s
                  </div>
                </div>
              </div>
              <div className="flex flex-col sm:items-end gap-2">
                <div className="font-mono text-2xl font-bold text-blue-300">
                  {data.attempt.score} pts
                </div>
                <ShareOnXButton
                  compact
                  text={buildDailyShareText({
                    challengeDate: data.challengeDate,
                    mode: data.mode,
                    isCorrect: data.attempt.isCorrect,
                    score: data.attempt.score,
                    responseTimeMs: data.attempt.responseTimeMs,
                  })}
                />
              </div>
            </div>
          )}

          {!data.attempt && (
            <div className="rounded-xl border border-[#25334F] bg-[#11192B] p-5 space-y-4">
              {data.mode === 'FLAG_ROULETTE' && data.payload.flagUrl && (
                <>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <img
                        src={data.payload.flagUrl}
                        alt="Daily flag challenge"
                        className="h-20 w-28 rounded-lg border border-[#25334F] object-cover"
                      />
                      <div>
                        <p className="text-sm text-slate-200">
                          Locate this country on the world map.
                        </p>
                        {selectedName && (
                          <p className="mt-1 text-xs text-blue-300">
                            Selected: {selectedName}
                          </p>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!user || !selectedIso3 || submitting}
                      onClick={() => selectedIso3 && void submitDaily(selectedIso3)}
                      className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
                    >
                      <Lock className="h-4 w-4" />
                      Submit Answer
                    </button>
                  </div>
                  <WorldMapPicker
                    selectedIso3={selectedIso3}
                    onSelectCountry={(c) => {
                      setSelectedIso3(c.iso3);
                      setSelectedName(c.name);
                    }}
                    disabled={!user}
                  />
                </>
              )}

              {data.mode === 'COUNTRY_HANGMAN' && data.payload.pattern && (
                <div className="space-y-4">
                  <p className="text-sm text-slate-300">
                    Identify today&apos;s country from its letter pattern:
                  </p>
                  <div className="flex flex-wrap justify-center gap-2 rounded-xl border border-[#25334F] bg-[#0B111E] p-6">
                    {data.payload.pattern.map((ch, idx) =>
                      ch === ' ' ? (
                        <div key={idx} className="w-4" />
                      ) : (
                        <div
                          key={idx}
                          className="flex h-11 w-9 items-center justify-center rounded-lg border border-[#25334F] bg-[#11192B] font-mono text-lg font-bold text-slate-300"
                        >
                          {ch === '_' ? '' : ch}
                        </div>
                      )
                    )}
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (hangmanGuess.trim()) void submitDaily(hangmanGuess.trim());
                    }}
                    className="flex gap-2"
                  >
                    <input
                      type="text"
                      value={hangmanGuess}
                      onChange={(e) => setHangmanGuess(e.target.value)}
                      disabled={!user || submitting}
                      placeholder="Enter country name..."
                      className="flex-1 rounded-lg border border-[#25334F] bg-[#0B111E] px-3.5 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={!user || submitting || hangmanGuess.trim().length < 2}
                      className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                    >
                      <Send className="h-4 w-4" />
                      Submit
                    </button>
                  </form>
                </div>
              )}

              {data.mode === 'BORDER_BATTLE' &&
                data.payload.silhouette &&
                data.payload.choices && (
                  <div className="space-y-4">
                    <CountrySilhouette silhouette={data.payload.silhouette} />
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {data.payload.choices.map((c) => (
                        <button
                          key={c.choiceId}
                          type="button"
                          disabled={!user || submitting}
                          onClick={() => void submitDaily(c.choiceId)}
                          className="rounded-xl border border-[#25334F] bg-[#0B111E] p-2.5 hover:border-blue-500 disabled:opacity-50"
                        >
                          <img
                            src={c.flagUrl}
                            alt="Daily flag choice"
                            className="w-full aspect-[4/3] rounded object-cover"
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

              {error && <p className="text-xs text-rose-300">{error}</p>}
            </div>
          )}
        </div>

        {/* Daily Leaderboard */}
        <div className="lg:col-span-4 rounded-xl border border-[#25334F] bg-[#11192B] overflow-hidden h-fit">
          <div className="border-b border-[#25334F] px-4 py-3 flex items-center gap-2">
            <Trophy className="h-4 w-4 text-amber-400" />
            <h2 className="text-sm font-semibold text-white">Today&apos;s Standings</h2>
          </div>
          {data.leaderboard.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">
              No completed attempts today yet.
            </div>
          ) : (
            <div className="divide-y divide-[#25334F]">
              {data.leaderboard.map((row, idx) => (
                <div
                  key={row.id}
                  className="flex items-center justify-between px-4 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-slate-400 w-4">#{idx + 1}</span>
                    {row.avatarUrl && (
                      <img
                        src={row.avatarUrl}
                        alt={row.username ?? 'Player'}
                        className="h-6 w-6 rounded border border-[#25334F]"
                      />
                    )}
                    <span className="font-medium text-white">{row.username}</span>
                  </div>
                  <div className="font-mono text-right">
                    <span className="font-semibold text-blue-300">{row.score}</span>
                    <span className="ml-2 text-slate-500">
                      {(row.responseTimeMs / 1000).toFixed(1)}s
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
