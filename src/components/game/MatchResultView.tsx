'use client';

import {
  CheckCircle2,
  Flame,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trophy,
  User,
  XCircle,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { GAME_MODE_META } from '../../shared/constants';
import { buildMatchShareQuery, buildMatchShareText } from '../../shared/share';
import type { MatchEndPayload } from '../../shared/types';
import { GlobiEmote } from '../emotes/GlobiEmote';
import { useAuth } from '../providers/AuthProvider';
import { playCue } from '../providers/Effects';
import { useSocket } from '../providers/SocketProvider';
import { GameImage } from '../ui/GameImage';
import { ShareOnXButton } from '../ui/ShareOnXButton';
import { TierBadge } from '../ui/TierBadge';

function ResultMascotHero({
  isWinner,
  isDraw,
}: {
  isWinner: boolean;
  isDraw: boolean;
}) {
  const emoteId = isDraw ? 'respect' : isWinner ? 'atlas_champion' : 'good_game';
  return (
    <div className="relative mx-auto mb-3 flex h-24 w-24 items-center justify-center rounded-2xl border-2 border-[#3c4887] bg-[#0e1438] shadow-lg">
      <GlobiEmote emoteId={emoteId} size={86} />
      {isWinner && (
        <span
          aria-hidden="true"
          className="absolute -top-2 -right-2 inline-flex h-7 w-7 items-center justify-center rounded-full bg-amber-400 text-slate-950 shadow"
        >
          <Sparkles className="h-4 w-4" />
        </span>
      )}
    </div>
  );
}

export function MatchResultView({ result }: { result: MatchEndPayload }) {
  const { user } = useAuth();
  const { rematchStatus: status, sendRematch, activeMatch } = useSocket();
  const rematchStatus = status?.matchId === result.matchId ? status : null;
  const [countryNames, setCountryNames] = useState<Record<string, string>>({});
  const [error, setError] = useState('');

  useEffect(() => {
    if (activeMatch?.matchId === result.matchId) {
      playCue(result.winnerId === user?.id ? 'win' : result.isDraw ? 'start' : 'miss');
    }
  }, [result.matchId, result.winnerId, result.isDraw, user?.id, activeMatch?.matchId]);

  useEffect(() => {
    fetch('/api/countries', { cache: 'force-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d?.countries) return;
        const map: Record<string, string> = {};
        for (const c of d.countries as Array<{ iso3: string; name: string }>) {
          map[c.iso3.toUpperCase()] = c.name;
        }
        setCountryNames(map);
      })
      .catch(() => {});
  }, []);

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

  // Compute best round streak & total bonus breakdowns from rounds
  let bestStreak = 0;
  let runningStreak = 0;
  let firstBonuses = 0;
  let speedBonuses = 0;
  let oppFirstBonuses = 0;
  let oppSpeedBonuses = 0;
  for (const r of result.rounds) {
    const mine = r.playerResults[me.playerId];
    const oppRes = r.playerResults[opponent.playerId];
    if (mine?.isCorrect) {
      runningStreak += 1;
      if (runningStreak > bestStreak) bestStreak = runningStreak;
    } else {
      runningStreak = 0;
    }
    firstBonuses += mine?.firstBonus ?? 0;
    speedBonuses += mine?.speedBonus ?? 0;
    oppFirstBonuses += oppRes?.firstBonus ?? 0;
    oppSpeedBonuses += oppRes?.speedBonus ?? 0;
  }

  const encouragement =
    result.abandonmentReason === 'forfeit'
      ? 'Match ended by forfeit. Jump into a fresh duel whenever you’re ready.'
      : result.state === 'ABANDONED'
        ? 'A player disconnected for more than 15 seconds.'
        : result.isDraw
          ? 'Neck-and-neck finish! Challenge a rematch to settle the score.'
          : isWinner
            ? bestStreak >= 3
              ? `Clinical run! You strung together a ${bestStreak}-round streak.`
              : decision
                ? `Clutch speed decided the tiebreak — well played!`
                : 'Great geography instincts! Share your card or go for another streak.'
            : me.correctCount === opponent.correctCount
              ? 'So close — identical correct count! Speed bonuses tipped this tiebreak.'
              : 'Review the rounds below to lock these flags into memory, then run it back!';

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
        <ResultMascotHero isWinner={isWinner} isDraw={result.isDraw} />

        <p className="text-xs font-semibold uppercase tracking-widest text-slate-400">
          {GAME_MODE_META[result.mode].label} •{' '}
          {result.isAiMatch
            ? 'AI Battle (Unranked)'
            : result.state === 'ABANDONED'
              ? 'Technical Abandonment'
              : 'Final Result'}
        </p>

        <h1
          className={`mt-1 text-3xl sm:text-5xl font-bold tracking-tight ${
            result.isDraw
              ? 'text-amber-300'
              : isWinner
                ? 'text-emerald-300'
                : isLoser
                  ? 'text-rose-300'
                  : 'text-white'
          }`}
        >
          {result.isDraw
            ? 'Match Drawn'
            : isWinner
              ? 'Victory!'
              : isLoser
                ? 'Defeat'
                : `${result.players[result.winnerId ?? '']?.username ?? 'Winner'} Wins`}
        </h1>

        <p className="mt-2 text-sm text-slate-300 max-w-xl mx-auto">{encouragement}</p>

        <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4 items-center rounded-xl border border-[#25334F] bg-[#0B111E] p-4">
          {/* Player 1 */}
          <div className="flex items-center justify-center sm:justify-start gap-3">
            <GameImage
              src={me.avatarUrl}
              alt={me.username}
              fallbackKind="avatar"
              className="h-12 w-12 rounded-xl border border-[#3c4887] bg-[#11192B] shrink-0"
            />
            <div className="text-left min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                {me.flagUrl && (
                  <GameImage
                    src={me.flagUrl}
                    alt={me.countryName ?? 'Flag'}
                    title={me.countryName}
                    className="h-4 w-6 rounded-sm border border-[#25334F] bg-[#11192B]"
                  />
                )}
                <span className="font-semibold text-white truncate">{me.username}</span>
                <TierBadge tier={me.tierAfter} />
              </div>
              <div className="text-xs font-mono text-slate-400 mt-0.5">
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
            <div className="text-4xl font-black font-mono text-white tabular-nums">
              {me.correctCount} <span className="text-slate-600">-</span> {opponent.correctCount}
            </div>
            <div className="mt-1 text-xs font-mono font-semibold text-sky-300 tabular-nums">
              {me.totalScore} pts – {opponent.totalScore} pts
            </div>
            {decision && result.state === 'MATCH_COMPLETED' && (
              <div className="mt-1.5 inline-flex flex-col items-center rounded-md border border-amber-400/30 bg-amber-500/10 px-2.5 py-1 text-xs text-amber-200">
                <span>{decision}</span>
                {me.totalScore === opponent.totalScore && (
                  <span className="text-[11px] text-slate-300">
                    {(me.cumulativeCorrectTimeMs / 1000).toFixed(3)}s –{' '}
                    {(opponent.cumulativeCorrectTimeMs / 1000).toFixed(3)}s on correct answers
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Opponent */}
          <div className="flex items-center justify-center sm:justify-end gap-3">
            <div className="text-right min-w-0">
              <div className="flex flex-wrap items-center justify-end gap-1.5">
                {opponent.isAi ? (
                  <span className="rounded border border-emerald-500/40 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                    AI
                  </span>
                ) : (
                  <TierBadge tier={opponent.tierAfter} />
                )}
                {opponent.isAi ? (
                  <span className="font-semibold text-white truncate">{opponent.username}</span>
                ) : (
                  <Link
                    href={`/profile/${encodeURIComponent(opponent.username)}`}
                    className="font-semibold text-white hover:text-sky-300 underline decoration-slate-600 truncate"
                    title={`View ${opponent.username}'s profile stats`}
                  >
                    {opponent.username}
                  </Link>
                )}
                {opponent.flagUrl && (
                  <GameImage
                    src={opponent.flagUrl}
                    alt={opponent.countryName ?? 'Flag'}
                    title={opponent.countryName}
                    className="h-4 w-6 rounded-sm border border-[#25334F] bg-[#11192B]"
                  />
                )}
              </div>
              <div className="text-xs font-mono text-slate-400 mt-0.5">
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
            <GameImage
              src={opponent.avatarUrl}
              alt={opponent.username}
              fallbackKind="avatar"
              className="h-12 w-12 rounded-xl border border-[#3c4887] bg-[#11192B] shrink-0"
            />
          </div>
        </div>

        {/* Opponent / Enemy Performance Comparison */}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
          <div className="rounded-xl border border-[#25334F] bg-[#182238]/60 p-3.5 space-y-1.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
              Your Match Stats ({me.username})
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate-200">
              <span>Accuracy: {me.accuracyPercent}%</span>
              <span>
                Avg Speed:{' '}
                {me.avgResponseTimeMs !== null ? `${(me.avgResponseTimeMs / 1000).toFixed(2)}s` : '—'}
              </span>
              <span className="text-amber-300">
                +{firstBonuses} First · +{speedBonuses} Speed
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-[#25334F] bg-[#0e1526] p-3.5 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-amber-300">
              <span>Opponent Stats ({opponent.username})</span>
              {!opponent.isAi && (
                <Link
                  href={`/profile/${encodeURIComponent(opponent.username)}`}
                  className="text-sky-300 hover:underline normal-case font-semibold"
                >
                  Open Profile →
                </Link>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-slate-200">
              <span>Accuracy: {opponent.accuracyPercent}%</span>
              <span>
                Avg Speed:{' '}
                {opponent.avgResponseTimeMs !== null
                  ? `${(opponent.avgResponseTimeMs / 1000).toFixed(2)}s`
                  : '—'}
              </span>
              <span className="text-amber-300">
                +{oppFirstBonuses} First · +{oppSpeedBonuses} Speed
              </span>
            </div>
          </div>
        </div>

        {/* Performance Metrics */}
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-5 gap-3 text-left">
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
            <div className="text-xs text-slate-400 flex items-center gap-1">
              <Flame className="h-3.5 w-3.5 text-amber-400" /> Bonuses Earned
            </div>
            <div className="mt-1 text-sm font-mono font-semibold text-amber-200">
              +{firstBonuses} First · +{speedBonuses} Speed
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
          <div className="col-span-2 sm:col-span-1 rounded-lg border border-[#25334F] bg-[#182238]/60 p-3">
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
          {!opponent.isAi && (
            <Link
              href={`/profile/${encodeURIComponent(opponent.username)}`}
              className="inline-flex items-center gap-2 rounded-lg border border-amber-400/40 bg-amber-500/10 px-4 py-2.5 text-sm font-medium text-amber-200 hover:bg-amber-500/20"
            >
              <User className="h-4 w-4" />
              Opponent Profile
            </Link>
          )}
          <Link
            href="/profile"
            className="inline-flex items-center gap-2 rounded-lg border border-[#25334F] bg-[#11192B] px-4 py-2.5 text-sm font-medium text-slate-200 hover:bg-[#182238]"
          >
            <User className="h-4 w-4" />
            My Profile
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

        {/* Live Win / Loss / Draw Social Card Preview */}
        <div className="mt-5 mx-auto max-w-md rounded-xl border border-[#25334F] bg-[#0B111E] p-2.5 text-left space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-slate-400 px-1">
            <span className="font-semibold text-slate-300">Share Card Preview ({isWinner ? 'WIN' : result.isDraw ? 'DRAW' : 'LOSS'})</span>
            <span>Auto-copied on Share · Ctrl+V in X</span>
          </div>
          <img
            src={ogImagePath}
            alt="Country Clash Match Result Card"
            className="w-full rounded-lg border border-[#25334F] aspect-[1200/630] object-cover"
          />
        </div>
      </div>

      {/* Per-Challenge Breakdown */}
      <div className="rounded-xl border border-[#25334F] bg-[#11192B] overflow-hidden">
        <div className="border-b border-[#25334F] px-5 py-3.5 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white">Challenge-by-Challenge Breakdown</h2>
          <span className="text-xs text-slate-400">
            Showing answers, speed, &amp; bonus breakdown
          </span>
        </div>
        <div className="divide-y divide-[#25334F]">
          {result.rounds.map((r) => {
            const myRound = r.playerResults[me.playerId];
            const oppRound = r.playerResults[opponent.playerId];
            const myPickedName = myRound?.submittedAnswerLabel
              ? countryNames[myRound.submittedAnswerLabel.toUpperCase()] ??
                myRound.submittedAnswerLabel
              : null;

            return (
              <div
                key={r.roundId}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-5 py-3.5"
              >
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs text-slate-400 w-7">#{r.roundNumber}</span>
                  <GameImage
                    src={r.correctCountry.flagUrl}
                    alt={r.correctCountry.name}
                    className="h-9 w-14 rounded border border-[#3a4379] bg-[#0B111E] shrink-0"
                  />
                  <div>
                    <div className="text-sm font-semibold text-white">{r.correctCountry.name}</div>
                    <div className="text-xs text-slate-400">
                      {myRound?.isCorrect ? (
                        <span className="text-emerald-300">
                          Solved
                          {myRound.firstBonus > 0 ? ` · +${myRound.firstBonus} First` : ''}
                          {myRound.speedBonus > 0 ? ` · +${myRound.speedBonus} Speed` : ''}
                        </span>
                      ) : myPickedName && result.mode !== 'COUNTRY_HANGMAN' ? (
                        <span className="text-rose-300">You picked: {myPickedName}</span>
                      ) : (
                        <span className="text-slate-400">
                          {myRound?.submitted ? 'Missed' : 'Timed out'}
                        </span>
                      )}
                    </div>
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
                      <span className="text-slate-400">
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

      {/* Share Card Preview (compact, below breakdown) */}
      <div className="rounded-xl border border-[#25334F] bg-[#11192B] p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="space-y-1 text-center sm:text-left">
          <div className="text-sm font-bold text-white">Share Your Match Card</div>
          <p className="text-xs text-slate-400">
            Download the result card image or post directly to X within the 280-character limit.
          </p>
          <div className="pt-1">
            <ShareOnXButton text={shareText} sharePath={sharePath} imagePath={ogImagePath} compact />
          </div>
        </div>
        <div className="w-full sm:w-72 overflow-hidden rounded-xl border border-[#25334F] bg-[#0B111E] shrink-0">
          <img src={ogImagePath} alt="X Share Card Preview" className="w-full h-auto block" />
        </div>
      </div>
    </div>
  );
}
