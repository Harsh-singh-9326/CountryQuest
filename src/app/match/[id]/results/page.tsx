'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { MatchResultView } from '../../../../components/game/MatchResultView';
import { useSocket } from '../../../../components/providers/SocketProvider';
import { getEloTier } from '../../../../shared/elo';
import type { MatchEndPayload, RoundEndPayload } from '../../../../shared/types';

export default function MatchResultsPage() {
  const params = useParams<{ id: string }>();
  const matchId = params.id;
  const { activeMatch } = useSocket();
  const [result, setResult] = useState<MatchEndPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (activeMatch?.matchId === matchId && activeMatch.finalResult) {
      setResult(activeMatch.finalResult);
      return;
    }

    fetch(`/api/matches/${matchId}`, { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) throw new Error('Match results unavailable');
        return res.json();
      })
      .then((data) => {
        const m = data.match;
        if (!m) throw new Error('Match not found');

        if (!['MATCH_COMPLETED', 'ABANDONED'].includes(m.state)) throw Error('No final score yet');
        m.rounds = m.rounds.filter((r: { completedAt: string | null }) => r.completedAt);
        const buildStats = (p: typeof m.player1, score: number) => {
          const rating = m.ratings[p.id];
          let correct = 0;
          let sumTime = 0;
          let timeCount = 0;
          let cumCorrectTime = 0;
          for (const r of m.rounds) {
            const ans = r.answers.find((a: { playerId: string }) => a.playerId === p.id);
            if (ans?.isCorrect) {
              correct += 1;
              cumCorrectTime += ans.responseTimeMs ?? 20000;
            }
            if (ans?.responseTimeMs != null) {
              sumTime += ans.responseTimeMs;
              timeCount += 1;
            }
          }
          return {
            playerId: p.id,
            username: p.username,
            avatarUrl: p.avatarUrl,
            totalScore: score,
            correctCount: correct,
            accuracyPercent: Math.round((correct / Math.max(1, m.rounds.length)) * 100),
            avgResponseTimeMs: timeCount > 0 ? Math.round(sumTime / timeCount) : null,
            cumulativeCorrectTimeMs: cumCorrectTime,
            flagUrl: p.flagUrl,
            countryName: p.countryName,
            ratingBefore: rating.before,
            ratingAfter: rating.after,
            ratingDelta: rating.after - rating.before,
            tierAfter: getEloTier(rating.after),
            leaderboardPosition: null,
          };
        };

        const rounds: RoundEndPayload[] = m.rounds.map(
          (r: {
            roundNumber: number;
            country: { iso3: string; iso2: string; name: string; flagUrl: string } | null;
            answers: Array<{
              playerId: string;
              submittedAnswer: string | null;
              isCorrect: boolean;
              pointsAwarded: number;
              basePoints: number;
              firstBonus: number;
              speedBonus: number;
              responseTimeMs: number | null;
            }>;
          }) => ({
            matchId: m.matchId,
            roundId: `${m.matchId}-${r.roundNumber}`,
            roundNumber: r.roundNumber,
            mode: m.mode,
            correctCountry: {
              iso3: r.country?.iso3 ?? 'UNK',
              iso2: r.country?.iso2 ?? 'xx',
              name: r.country?.name ?? 'Unknown',
              flagUrl: r.country?.flagUrl ?? '/avatars/globe.svg',
              centroid: [0, 0],
            },
            playerResults: Object.fromEntries(
              r.answers.map((a) => [
                a.playerId,
                {
                  playerId: a.playerId,
                  username: a.playerId === m.player1.id ? m.player1.username : m.player2.username,
                  submitted: a.submittedAnswer !== null,
                  isCorrect: a.isCorrect,
                  pointsAwarded: a.pointsAwarded,
                  basePoints: a.basePoints,
                  firstBonus: a.firstBonus,
                  speedBonus: a.speedBonus,
                  responseTimeMs: a.responseTimeMs,
                  submittedAnswerLabel: a.submittedAnswer,
                },
              ]),
            ),
            scores: {
              [m.player1.id]: m.player1Score,
              [m.player2.id]: m.player2Score,
            },
            nextRoundStartsAt: null,
          }),
        );

        setResult({
          matchId: m.matchId,
          mode: m.mode,
          state: m.state === 'ABANDONED' ? 'ABANDONED' : 'MATCH_COMPLETED',
          isDraw: m.isDraw,
          winnerId: m.winnerId,
          loserId:
            m.winnerId === null ? null : m.winnerId === m.player1.id ? m.player2.id : m.player1.id,
          abandonmentReason: m.abandonmentReason,
          players: {
            [m.player1.id]: buildStats(m.player1, m.player1Score),
            [m.player2.id]: buildStats(m.player2, m.player2Score),
          },
          rounds,
          completedAt: m.completedAt || new Date().toISOString(),
        });
      })
      .catch((err) => setError(err.message));
  }, [matchId, activeMatch]);

  if (error) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center space-y-4">
        <p className="text-rose-300">{error}</p>
        <Link
          href="/history"
          className="inline-block rounded-lg border border-[#25334F] bg-[#11192B] px-4 py-2 text-sm text-slate-200"
        >
          Back to Match History
        </Link>
      </div>
    );
  }

  if (!result) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 text-sm text-slate-400">
        Loading match results...
      </div>
    );
  }

  return <MatchResultView result={result} />;
}
