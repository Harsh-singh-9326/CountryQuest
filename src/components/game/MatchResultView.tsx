'use client';

import {
  Award,
  CheckCircle2,
  Crown,
  MinusCircle,
  RefreshCw,
  RotateCcw,
  Trophy,
  User,
  XCircle,
} from 'lucide-react';
import Link from 'next/link';
import { playCue } from '../providers/Effects';
import { useEffect, useState } from 'react';
import { GAME_MODE_META } from '../../shared/constants';
import { buildMatchShareQuery, buildMatchShareText } from '../../shared/share';
import type { MatchEndPayload } from '../../shared/types';
import { useAuth } from '../providers/AuthProvider';
import { useSocket } from '../providers/SocketProvider';
import { ShareOnXButton } from '../ui/ShareOnXButton';
import { TierBadge } from '../ui/TierBadge';

export function MatchResultView({ result }: { result: MatchEndPayload }) {
  const { user } = useAuth();
  const { rematchStatus: status, sendRematch, activeMatch } = useSocket();
  const rematchStatus = status?.matchId === result.matchId ? status : null;
  const [error, setError] = useState('');
  useEffect(() => {
    if (activeMatch?.matchId === result.matchId)
      playCue(result.winnerId === user?.id ? 'win' : result.isDraw ? 'start' : 'miss');
  }, [result.matchId, result.winnerId, result.isDraw, user?.id, activeMatch?.matchId]);
  const playerIds = Object.keys(result.players);
  const me = (user ? result.players[user.id] : null) ?? result.players[playerIds[0]];
  const opponent =
    playerIds.map((id) => result.players[id]).find((p) => p.playerId !== me.playerId) ?? me;

  const isWinner = !result.isDraw && result.winnerId === me.playerId;
  const isLoser = !result.isDraw && result.loserId === me.playerId;
  let decision: string | undefined;
  if (result.state === 'ABANDONED') {
    decision = result.abandonmentReason === 'forfeit' ? 'Forfeit' : 'Disconnect';
  } else if (!result.isDraw && me.correctCount === opponent.correctCount) {
    decision = me.totalScore === opponent.totalScore ? 'Time tiebreak' : 'Points tiebreak';
  }
  const myRematchAccepted = Boolean(user && rematchStatus?.acceptedPlayerIds.includes(user.id));
  const opponentRematchAccepted = Boolean(
    rematchStatus?.acceptedPlayerIds.some((id) => id !== user?.id),
  );
  const shareParams = {
    mode: result.mode,
    meName: me.username,
    myCorrect: me.correctCount,
    opponentCorrect: opponent.correctCount,
    myScore: me.totalScore,
    opponentScore: opponent.totalScore,
    decision,
    opponentName: opponent.username,
    opponentCountry: opponent.countryName,
    isAiMatch: result.isAiMatch,
    isDraw: result.isDraw,
    didWin: isWinner,
    accuracyPercent: me.accuracyPercent,
    ratingAfter: me.ratingAfter,
    ratingDelta: me.ratingDelta,
    leaderboardRank: me.leaderboardPosition,
  };
  const shareText = buildMatchShareText(shareParams);
  const shareQuery = buildMatchShareQuery(shareParams);
  const sharePath = `/share?${shareQuery}`;
  const ogImagePath = `/api/og?${shareQuery}`;

  return (
    <div className="results mx-auto max-w-5xl px-4 py-8 space-y-6">
      {/* Winner / Draw / Abandonment Banner */}
      <div className="rounded-2xl border border-[#25334F] bg-[#11192B] p-6 sm:p-8 text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-[#25334F] bg-[#182238]">
          {result.isDraw ? (
            <MinusCircle className="h-6 w-6 text-amber-400" />
          ) : isWinner ? (
            <Crown className="h-6 w-6 text-emerald-400" />
          ) : (
            <Award className="h-6 w-6 text-rose-400" />
          )}
        </div>

        <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">
          {GAME_MODE_META[result.mode].label} •{' '}
          {result.isAiMatch
            ? 'AI Battle (Unranked)'
            : result.state === 'ABANDONED'
              ? 'Technical Abandonment'
              : 'Final Result'}
        </p>

        <h1 className="mt-1 text-3xl sm:text-4xl font-bold tracking-tight text-white">
          {result.isDraw
            ? 'Match Drawn'
            : isWinner
              ? 'Victory!'
              : isLoser
                ? 'Defeat'
                : `${result.players[result.winnerId ?? '']?.username ?? 'Winner'} Wins`}
        </h1>

        {result.abandonmentReason === 'forfeit' && <p>Match ended by forfeit.</p>}
        {result.state === 'ABANDONED' && result.abandonmentReason === 'disconnect_timeout' && (
          <p className="mt-2 text-sm text-amber-300">
            A player disconnected for more than 15 seconds.
          </p>
        )}

        <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4 items-center rounded-xl border border-[#25334F] bg-[#0B111E] p-4">
          {/* Player 1 */}
          <div className="flex items-center justify-center sm:justify-start gap-3">
            <img
              src={me.avatarUrl}
              alt={me.username}
              className="h-12 w-12 rounded-lg border border-[#25334F]"
            />
            <div className="text-left">
              <div className="flex items-center gap-2">
                {me.flagUrl && (
                  <img
                    src={me.flagUrl}
                    alt={me.countryName ?? 'Flag'}
                    title={me.countryName}
                    className="h-4 w-6 rounded-sm object-cover"
                  />
                )}
                <span className="font-semibold text-white">{me.username}</span>
                <TierBadge tier={me.tierAfter} />
              </div>
              <div className="text-xs font-mono text-slate-400">
                {me.ratingBefore} → {me.ratingAfter}{' '}
                <span className={me.ratingDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                  ({me.ratingDelta >= 0 ? `+${me.ratingDelta}` : me.ratingDelta})
                </span>
              </div>
            </div>
          </div>

          {/* Score Center */}
          <div className="py-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Correct answers{result.rounds.length > 0 && ` out of ${result.rounds.length}`}
            </div>
            <div className="text-4xl font-black font-mono text-white">
              {me.correctCount} <span className="text-slate-600">-</span> {opponent.correctCount}
            </div>
            <div className="mt-1 text-xs font-mono font-semibold text-sky-300">
              {me.totalScore} pts – {opponent.totalScore} pts
            </div>
            {decision && result.state === 'MATCH_COMPLETED' && (
              <div className="mt-1 text-xs text-slate-300">
                {decision}
                {me.totalScore === opponent.totalScore && (
                  <div>
                    {(me.cumulativeCorrectTimeMs / 1000).toFixed(3)}s –{' '}
                    {(opponent.cumulativeCorrectTimeMs / 1000).toFixed(3)}s on correct answers
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Opponent */}
          <div className="flex items-center justify-center sm:justify-end gap-3">
            <div className="text-right">
              <div className="flex items-center justify-end gap-2">
                {opponent.isAi ? (
                  <span className="rounded border border-emerald-500/40 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                    AI
                  </span>
                ) : (
                  <TierBadge tier={opponent.tierAfter} />
                )}
                <span className="font-semibold text-white">{opponent.username}</span>
                {opponent.flagUrl && (
                  <img
                    src={opponent.flagUrl}
                    alt={opponent.countryName ?? 'Flag'}
                    title={opponent.countryName}
                    className="h-4 w-6 rounded-sm object-cover"
                  />
                )}
              </div>
              <div className="text-xs font-mono text-slate-400">
                {result.isAiMatch ? (
                  <span>Unranked AI Opponent</span>
                ) : (
                  <>
                    {opponent.ratingBefore} → {opponent.ratingAfter}{' '}
                    <span
                      className={opponent.ratingDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'}
                    >
                      (
                      {opponent.ratingDelta >= 0
                        ? `+${opponent.ratingDelta}`
                        : opponent.ratingDelta}
                      )
                    </span>
                  </>
                )}
              </div>
            </div>
            <img
              src={opponent.avatarUrl}
              alt={opponent.username}
              className="h-12 w-12 rounded-lg border border-[#25334F]"
            />
          </div>
        </div>

        {/* Performance Metrics */}
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-left">
          <div className="rounded-lg border border-[#25334F] bg-[#182238]/60 p-3">
            <div className="text-xs text-slate-400">Your Accuracy</div>
            <div className="mt-1 text-lg font-mono font-semibold text-white">
              {me.accuracyPercent}%
            </div>
          </div>
          <div className="rounded-lg border border-[#25334F] bg-[#182238]/60 p-3">
            <div className="text-xs text-slate-400">Avg Response</div>
            <div className="mt-1 text-lg font-mono font-semibold text-white">
              {me.avgResponseTimeMs !== null ? `${(me.avgResponseTimeMs / 1000).toFixed(2)}s` : '—'}
            </div>
          </div>
          <div className="rounded-lg border border-[#25334F] bg-[#182238]/60 p-3">
            <div className="text-xs text-slate-400">Rating Change</div>
            <div
              className={`mt-1 text-lg font-mono font-semibold ${
                result.isAiMatch
                  ? 'text-slate-300'
                  : me.ratingDelta >= 0
                    ? 'text-emerald-400'
                    : 'text-rose-400'
              }`}
            >
              {result.isAiMatch
                ? 'Unranked (0 Elo)'
                : `${me.ratingDelta >= 0 ? `+${me.ratingDelta}` : me.ratingDelta} Elo`}
            </div>
          </div>
          <div className="rounded-lg border border-[#25334F] bg-[#182238]/60 p-3">
            <div className="text-xs text-slate-400">Leaderboard Rank</div>
            <div className="mt-1 text-lg font-mono font-semibold text-blue-300">
              {me.leaderboardPosition ? `#${me.leaderboardPosition}` : '—'}
            </div>
          </div>
        </div>

        {/* Action Buttons — never auto-starts next match */}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {error && <p role="alert">{error}</p>}
          {opponentRematchAccepted && !myRematchAccepted && !rematchStatus?.declinedByPlayerId && (
            <button className="mini" onClick={() => void sendRematch(result.matchId, false)}>
              Decline
            </button>
          )}
          {user &&
            activeMatch?.matchId === result.matchId &&
            result.players[user.id] !== undefined && (
              <button
                type="button"
                onClick={async () => {
                  const res = await sendRematch(result.matchId, true);
                  if (!res.ok) setError(res.error || 'Rematch expired');
                }}
                disabled={myRematchAccepted || Boolean(rematchStatus?.declinedByPlayerId)}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
              >
                <RefreshCw className="h-4 w-4" />
                {rematchStatus?.declinedByPlayerId
                  ? 'Rematch Declined'
                  : myRematchAccepted
                    ? 'Waiting for Opponent...'
                    : opponentRematchAccepted
                      ? 'Accept Rematch!'
                      : 'Rematch'}
              </button>
            )}
          <Link
            href={result.isAiMatch ? '/play-ai' : '/play'}
            className="inline-flex items-center gap-2 rounded-lg border border-[#25334F] bg-[#182238] px-4 py-2.5 text-sm font-medium text-slate-100 hover:bg-[#202d49]"
          >
            <RotateCcw className="h-4 w-4" />
            {result.isAiMatch ? 'Choose Another Bot' : 'Play Again'}
          </Link>
          {result.isAiMatch && (
            <Link
              href="/ai-history"
              className="inline-flex items-center gap-2 rounded-lg border border-[#25334F] bg-[#11192B] px-4 py-2.5 text-sm font-medium text-slate-200 hover:bg-[#182238]"
            >
              AI Match History
            </Link>
          )}
          <Link
            href="/profile"
            className="inline-flex items-center gap-2 rounded-lg border border-[#25334F] bg-[#11192B] px-4 py-2.5 text-sm font-medium text-slate-200 hover:bg-[#182238]"
          >
            <User className="h-4 w-4" />
            View Profile
          </Link>
          <Link
            href="/leaderboard"
            className="inline-flex items-center gap-2 rounded-lg border border-[#25334F] bg-[#11192B] px-4 py-2.5 text-sm font-medium text-slate-200 hover:bg-[#182238]"
          >
            <Trophy className="h-4 w-4" />
            View Leaderboard
          </Link>
          <ShareOnXButton text={shareText} sharePath={sharePath} imagePath={ogImagePath} />
        </div>

        <div className="mt-5 mx-auto max-w-md overflow-hidden rounded-xl border border-[#25334F] bg-[#0B111E]">
          <img
            src={ogImagePath}
            alt="X Share Card Preview"
            className="w-full h-auto block"
          />
        </div>
      </div>

      {/* Per-Challenge Breakdown */}
      <div className="rounded-xl border border-[#25334F] bg-[#11192B] overflow-hidden">
        <div className="border-b border-[#25334F] px-5 py-3.5">
          <h2 className="text-sm font-semibold text-white">Challenge-by-Challenge Breakdown</h2>
        </div>
        <div className="divide-y divide-[#25334F]">
          {result.rounds.map((r) => {
            const myRound = r.playerResults[me.playerId];
            const oppRound = r.playerResults[opponent.playerId];
            return (
              <div
                key={r.roundId}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3.5"
              >
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs text-slate-400 w-8">#{r.roundNumber}</span>
                  <img
                    src={r.correctCountry.flagUrl}
                    alt={r.correctCountry.name}
                    className="h-7 w-10 rounded border border-[#25334F] object-cover"
                  />
                  <div>
                    <div className="text-sm font-medium text-white">{r.correctCountry.name}</div>
                    <div className="text-xs text-slate-400">{r.correctCountry.iso3}</div>
                  </div>
                </div>

                <div className="flex items-center gap-6 text-xs font-mono">
                  <div className="flex items-center gap-1.5">
                    {myRound?.isCorrect ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    ) : (
                      <XCircle className="h-4 w-4 text-rose-400" />
                    )}
                    <span className="text-slate-300">{me.username}:</span>
                    <span className="font-semibold text-white">+{myRound?.pointsAwarded ?? 0}</span>
                    {myRound?.responseTimeMs != null && (
                      <span className="text-slate-500">
                        ({(myRound.responseTimeMs / 1000).toFixed(1)}s)
                      </span>
                    )}
                  </div>

                  {opponent.playerId !== me.playerId && (
                    <div className="flex items-center gap-1.5">
                      {oppRound?.isCorrect ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      ) : (
                        <XCircle className="h-4 w-4 text-rose-400" />
                      )}
                      <span className="text-slate-300">{opponent.username}:</span>
                      <span className="font-semibold text-white">
                        +{oppRound?.pointsAwarded ?? 0}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
