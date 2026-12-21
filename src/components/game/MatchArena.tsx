'use client';

import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Flag,
  Lock,
  ShieldAlert,
  Smile,
  Swords,
  Volume2,
  VolumeX,
  WifiOff,
  XCircle,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { GAME_MODE_META } from '../../shared/constants';
import { getEmoteById } from '../../shared/emotes';
import type { ActiveMatchSnapshot } from '../../shared/types';
import { GlobiEmote } from '../emotes/GlobiEmote';
import { useAuth } from '../providers/AuthProvider';
import { useSocket } from '../providers/SocketProvider';
import { TierBadge } from '../ui/TierBadge';
import { CountrySilhouette } from './CountrySilhouette';
import { HangmanBoard } from './HangmanBoard';
import { MatchResultView } from './MatchResultView';
import { WorldMapPicker } from './WorldMapPicker';

export function MatchArena({ matchId }: { matchId: string }) {
  const { user, settings } = useAuth();
  const {
    activeMatch,
    connectionStatus,
    sendReady,
    submitAnswer,
    guessHangmanLetter,
    solveHangmanName,
    requestReconnectSnapshot,
    cancelledNotice,
    equippedEmotes,
    muteEmotes,
    setMuteEmotes,
    activeEmotesByPlayer,
    sendEmote,
  } = useSocket();

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [selectedMapCountry, setSelectedMapCountry] = useState<{
    iso3: string;
    name: string;
  } | null>(null);
  const [selectedChoiceId, setSelectedChoiceId] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [emotePickerOpen, setEmotePickerOpen] = useState(false);
  const [emoteCooldownUntil, setEmoteCooldownUntil] = useState(0);

  // Sync/recover match snapshot on mount or reconnect
  useEffect(() => {
    if (connectionStatus === 'connected') {
      if (!activeMatch || activeMatch.matchId !== matchId) {
        void requestReconnectSnapshot(matchId);
      }
    }
  }, [connectionStatus, activeMatch, matchId, requestReconnectSnapshot]);

  // Smooth UI timer display (display-only; server enforces authoritative timers)
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 100);
    return () => clearInterval(id);
  }, []);

  // Reset per-round selections when round changes
  const currentRoundId = activeMatch?.round?.roundId ?? null;
  useEffect(() => {
    setSelectedMapCountry(null);
    setSelectedChoiceId(null);
    setSubmitError(null);
    setSubmitting(false);
  }, [currentRoundId]);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <p className="text-slate-300">Please sign in to join or view this match.</p>
        <Link
          href="/auth/login"
          className="mt-4 inline-block rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white"
        >
          Sign In
        </Link>
      </div>
    );
  }

  if (cancelledNotice && cancelledNotice.matchId === matchId) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16">
        <div className="rounded-xl border border-amber-500/40 bg-[#11192B] p-6 text-center space-y-4">
          <AlertCircle className="mx-auto h-8 w-8 text-amber-400" />
          <h1 className="text-xl font-semibold text-white">Match Cancelled</h1>
          <p className="text-sm text-slate-300">{cancelledNotice.message}</p>
          <Link
            href="/play"
            className="inline-block rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white"
          >
            Back to Play Online
          </Link>
        </div>
      </div>
    );
  }

  if (!activeMatch || activeMatch.matchId !== matchId) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center space-y-4">
        <div className="rounded-xl border border-[#25334F] bg-[#11192B] p-8">
          <p className="text-sm text-slate-300">Synchronizing match state...</p>
          <button
            type="button"
            onClick={() => void requestReconnectSnapshot(matchId)}
            className="mt-4 rounded-lg border border-[#25334F] bg-[#182238] px-4 py-2 text-xs font-medium text-slate-200 hover:bg-[#22304d]"
          >
            Retry Sync
          </button>
        </div>
      </div>
    );
  }

  if (
    (activeMatch.state === 'MATCH_COMPLETED' || activeMatch.state === 'ABANDONED') &&
    activeMatch.finalResult
  ) {
    return <MatchResultView result={activeMatch.finalResult} />;
  }

  const snap: ActiveMatchSnapshot = activeMatch;
  const me = snap.players.find((p) => p.id === user.id) ?? snap.players[0];
  const opponent = snap.players.find((p) => p.id !== me.id) ?? snap.players[1];
  const modeMeta = GAME_MODE_META[snap.mode];

  // =========================================================================
  // VERSUS LOBBY & COUNTDOWN
  // =========================================================================
  if (
    snap.state === 'MATCHED' ||
    snap.state === 'READY' ||
    snap.state === 'COUNTDOWN'
  ) {
    const countdownSec = snap.countdownEndsAt
      ? Math.max(1, Math.ceil((snap.countdownEndsAt - nowMs) / 1000))
      : null;

    return (
      <div className="mx-auto max-w-4xl px-4 py-10 space-y-6">
        <div className="rounded-2xl border border-[#25334F] bg-[#11192B] p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#25334F] pb-4">
            <div>
              <span className="text-xs font-semibold uppercase tracking-widest text-blue-400">
                {snap.isAiMatch ? '1v1 AI Battle' : '1v1 Ranked Match'} • Versus Lobby
              </span>
              <h1 className="mt-1 text-2xl font-bold text-white">{modeMeta.label}</h1>
              <p className="text-sm text-slate-400">{modeMeta.rules}</p>
            </div>
            <div className="rounded-lg border border-[#25334F] bg-[#182238] px-3 py-1.5 text-xs font-mono text-slate-200">
              {snap.state === 'COUNTDOWN'
                ? `STARTING IN ${countdownSec}s`
                : '5 CHALLENGES • 20s EACH'}
            </div>
          </div>

          <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
            {/* Player 1 */}
            <div className="rounded-xl border border-[#25334F] bg-[#0B111E] p-5 text-center space-y-3">
              <img
                src={me.avatarUrl}
                alt={me.username}
                className="mx-auto h-16 w-16 rounded-xl border border-[#25334F]"
              />
              <div>
                <div className="flex items-center justify-center gap-2">
                  {me.flagUrl && (
                    <img
                      src={me.flagUrl}
                      alt={me.countryName ?? 'Flag'}
                      title={me.countryName}
                      className="h-4 w-6 rounded-sm border border-[#25334F] object-cover"
                    />
                  )}
                  <span className="text-lg font-semibold text-white">{me.username}</span>
                </div>
                {me.countryName && (
                  <div className="text-xs text-slate-400 mt-0.5">{me.countryName}</div>
                )}
                <div className="mt-1 flex items-center justify-center gap-2">
                  <span className="font-mono text-sm text-slate-300">
                    {me.rating} Elo
                  </span>
                  <TierBadge tier={me.tier} />
                </div>
              </div>
              <div
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                  me.ready
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    : 'bg-slate-800 text-slate-400 border border-slate-700'
                }`}
              >
                {me.ready ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5" /> Ready
                  </>
                ) : (
                  'Waiting...'
                )}
              </div>
            </div>

            {/* VS Center */}
            <div className="text-center space-y-3">
              {snap.state === 'COUNTDOWN' && countdownSec !== null ? (
                <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-full border-2 border-blue-500 bg-blue-600/20 font-mono text-4xl font-bold text-white animate-pulse">
                  {countdownSec}
                </div>
              ) : (
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-[#25334F] bg-[#182238] text-blue-400">
                  <Swords className="h-7 w-7" />
                </div>
              )}
              <div className="text-xs font-mono uppercase tracking-widest text-slate-400">
                {snap.state === 'COUNTDOWN' ? 'Get Ready!' : 'Versus'}
              </div>
            </div>

            {/* Player 2 */}
            <div className="rounded-xl border border-[#25334F] bg-[#0B111E] p-5 text-center space-y-3">
              <img
                src={opponent.avatarUrl}
                alt={opponent.username}
                className="mx-auto h-16 w-16 rounded-xl border border-[#25334F]"
              />
              <div>
                <div className="flex items-center justify-center gap-2">
                  {opponent.flagUrl && !opponent.isAi && (
                    <img
                      src={opponent.flagUrl}
                      alt={opponent.countryName ?? 'Flag'}
                      title={opponent.countryName}
                      className="h-4 w-6 rounded-sm border border-[#25334F] object-cover"
                    />
                  )}
                  <span className="text-lg font-semibold text-white">
                    {opponent.username}
                  </span>
                  {opponent.isAi && (
                    <span className="rounded border border-emerald-500/40 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                      AI
                    </span>
                  )}
                </div>
                {!opponent.isAi && opponent.countryName && (
                  <div className="text-xs text-slate-400 mt-0.5">{opponent.countryName}</div>
                )}
                {opponent.isAi && opponent.flagUrl && (
                  <div className="mt-1.5 flex items-center justify-center gap-1.5 text-xs text-slate-300">
                    <img
                      src={opponent.flagUrl}
                      alt={opponent.countryName ?? 'Country'}
                      className="h-4 w-6 rounded-sm border border-[#25334F] object-cover"
                    />
                    <span>{opponent.countryName}</span>
                    {opponent.aiDifficulty && (
                      <span className="text-slate-500 uppercase font-mono">
                        • {opponent.aiDifficulty}
                      </span>
                    )}
                  </div>
                )}
                <div className="mt-1 flex items-center justify-center gap-2">
                  <span className="font-mono text-sm text-slate-300">
                    {opponent.isAi ? `${opponent.aiPersonality?.replace(/_/g, ' ')}` : `${opponent.rating} Elo`}
                  </span>
                  {!opponent.isAi && <TierBadge tier={opponent.tier} />}
                </div>
              </div>
              <div
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                  opponent.ready
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    : 'bg-slate-800 text-slate-400 border border-slate-700'
                }`}
              >
                {opponent.ready ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5" /> Ready
                  </>
                ) : (
                  'Not Ready'
                )}
              </div>
            </div>
          </div>

          <div className="mt-8 flex justify-center">
            {snap.state !== 'COUNTDOWN' && (
              <button
                type="button"
                onClick={() => void sendReady(matchId, !me.ready)}
                className={`rounded-lg px-8 py-3 text-sm font-semibold transition-colors ${
                  me.ready
                    ? 'border border-[#25334F] bg-[#182238] text-slate-200 hover:bg-[#22304d]'
                    : 'bg-blue-600 text-white hover:bg-blue-500'
                }`}
              >
                {me.ready ? 'Cancel Ready' : 'Ready Up'}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // ACTIVE GAMEPLAY & ROUND REVEAL
  // =========================================================================
  const round = snap.round;
  const lastCompleted =
    snap.state === 'ROUND_COMPLETED'
      ? snap.completedRounds[snap.completedRounds.length - 1]
      : null;

  const remainingMs = round ? Math.max(0, round.endsAt - nowMs) : 0;
  const remainingSec = (remainingMs / 1000).toFixed(1);
  const progressPct = round
    ? Math.max(0, Math.min(100, (remainingMs / round.durationMs) * 100))
    : 0;

  const mySubmitted = snap.submittedPlayerIds.includes(me.id);
  const opponentSubmitted = snap.submittedPlayerIds.includes(opponent.id);

  const handleLockFlagRoulette = async () => {
    if (!round || !selectedMapCountry || mySubmitted || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    const res = await submitAnswer(matchId, round.roundId, selectedMapCountry.iso3);
    if (!res.ok) setSubmitError(res.error ?? 'Submission failed');
    setSubmitting(false);
  };

  const handleLockBorderChoice = async (choiceId: string) => {
    if (!round || mySubmitted || submitting || snap.state !== 'ACTIVE') return;
    setSelectedChoiceId(choiceId);
    setSubmitting(true);
    setSubmitError(null);
    const res = await submitAnswer(matchId, round.roundId, choiceId);
    if (!res.ok) setSubmitError(res.error ?? 'Submission failed');
    setSubmitting(false);
  };

  const myActiveEmote = activeEmotesByPlayer[me.id];
  const oppActiveEmote = activeEmotesByPlayer[opponent.id];
  const animationsEnabled = settings ? settings.animationsEnabled : true;
  const emoteCooldownSec = Math.max(0, Math.ceil((emoteCooldownUntil - nowMs) / 1000));

  const handleSendEmote = async (emoteId: string) => {
    setEmotePickerOpen(false);
    const res = await sendEmote(matchId, emoteId);
    if (res.ok) {
      setEmoteCooldownUntil(Date.now() + 3000);
    } else if (res.retryAfterMs) {
      setEmoteCooldownUntil(Date.now() + res.retryAfterMs);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-3 sm:px-6 py-4 space-y-4">
      {/* Opponent Disconnection Grace Notice */}
      {snap.opponentDisconnected && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-950/50 px-4 py-2 text-xs sm:text-sm text-amber-200">
          <div className="flex items-center gap-2">
            <WifiOff className="h-4 w-4 text-amber-400 shrink-0" />
            <span>
              {opponent.username} disconnected. Waiting up to{' '}
              {snap.reconnectGraceEndsAt
                ? Math.max(0, Math.ceil((snap.reconnectGraceEndsAt - nowMs) / 1000))
                : 15}
              s for reconnection (round clock continues).
            </span>
          </div>
        </div>
      )}

      {/* Top Competitive HUD */}
      <div className="relative rounded-xl border border-[#25334F] bg-[#11192B] p-3 sm:p-4">
        <div className="grid grid-cols-3 items-center gap-2">
          {/* Player 1 Score + Emote Controls */}
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <div className="relative shrink-0">
              <img
                src={me.avatarUrl}
                alt={me.username}
                className="h-9 w-9 sm:h-10 sm:w-10 rounded-lg border border-[#25334F]"
              />
              {myActiveEmote && (
                <div
                  className="pointer-events-none absolute -top-2 left-10 z-30 flex items-center gap-1 rounded-xl border border-blue-500/50 bg-[#0B111E]/95 p-1 shadow-lg"
                  title={getEmoteById(myActiveEmote.emoteId)?.name}
                >
                  <GlobiEmote
                    emoteId={myActiveEmote.emoteId}
                    size={48}
                    animate={animationsEnabled}
                  />
                </div>
              )}
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                {me.flagUrl && (
                  <img
                    src={me.flagUrl}
                    alt={me.countryName ?? 'Flag'}
                    title={me.countryName}
                    className="h-3.5 w-5 rounded-sm object-cover shrink-0"
                  />
                )}
                <span className="truncate text-xs sm:text-sm font-semibold text-white">
                  {me.username}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-xs">
                <span className="font-mono font-bold text-blue-400 text-sm sm:text-base">
                  {snap.scores[me.id] ?? 0}
                </span>
                {mySubmitted && (
                  <span className="inline-flex items-center gap-0.5 text-[11px] text-emerald-400">
                    <Lock className="h-3 w-3" /> Locked
                  </span>
                )}
              </div>
            </div>

            {/* Compact Emote Picker Trigger & Mute */}
            <div className="flex items-center gap-1 ml-1">
              <button
                type="button"
                onClick={() => setEmotePickerOpen((o) => !o)}
                disabled={emoteCooldownSec > 0}
                className="inline-flex items-center gap-1 rounded-md border border-[#25334F] bg-[#182238] px-2 py-1 text-[11px] text-slate-200 hover:border-blue-500 disabled:opacity-50"
                title={emoteCooldownSec > 0 ? `Emote cooldown: ${emoteCooldownSec}s` : 'Send Globi Emote'}
                aria-label="Open emote picker"
              >
                <Smile className="h-3.5 w-3.5 text-amber-400" />
                {emoteCooldownSec > 0 && <span className="font-mono">{emoteCooldownSec}</span>}
              </button>
              <button
                type="button"
                onClick={() => setMuteEmotes(!muteEmotes)}
                className="rounded-md border border-[#25334F] bg-[#182238] p-1 text-slate-400 hover:text-white"
                title={muteEmotes ? 'Unmute opponent emotes' : 'Mute opponent emotes'}
                aria-label={muteEmotes ? 'Unmute emotes' : 'Mute emotes'}
              >
                {muteEmotes ? (
                  <VolumeX className="h-3.5 w-3.5 text-rose-400" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
          </div>

          {/* Center Round + Timer */}
          <div className="text-center">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {modeMeta.label} • {snap.currentRoundNumber}/{snap.totalRounds}
            </div>
            <div
              className={`mt-0.5 inline-flex items-center gap-1 font-mono text-lg sm:text-2xl font-bold ${
                remainingMs <= 5000 && snap.state === 'ACTIVE'
                  ? 'text-rose-400'
                  : 'text-white'
              }`}
            >
              <Clock className="h-4 w-4 text-slate-400" />
              {snap.state === 'ROUND_COMPLETED' ? '0.0s' : `${remainingSec}s`}
            </div>
          </div>

          {/* Opponent Score */}
          <div className="flex items-center justify-end gap-2.5 text-right min-w-0">
            <div className="min-w-0">
              <div className="flex items-center justify-end gap-1.5">
                {opponent.isAi && (
                  <span className="rounded border border-emerald-500/40 bg-emerald-500/15 px-1 py-0.2 text-[9px] font-bold uppercase text-emerald-300">
                    AI
                  </span>
                )}
                <span className="truncate text-xs sm:text-sm font-semibold text-white">
                  {opponent.username}
                </span>
                {opponent.flagUrl && (
                  <img
                    src={opponent.flagUrl}
                    alt={opponent.countryName ?? 'Flag'}
                    title={opponent.countryName}
                    className="h-3.5 w-5 rounded-sm object-cover shrink-0"
                  />
                )}
              </div>
              <div className="flex items-center justify-end gap-1.5 text-xs">
                {opponentSubmitted ? (
                  <span className="inline-flex items-center gap-0.5 text-[11px] text-amber-300">
                    <Lock className="h-3 w-3" /> Answered
                  </span>
                ) : (
                  <span className="text-[11px] text-slate-500">Thinking...</span>
                )}
                <span className="font-mono font-bold text-slate-200 text-sm sm:text-base">
                  {snap.scores[opponent.id] ?? 0}
                </span>
              </div>
            </div>
            <div className="relative shrink-0">
              <img
                src={opponent.avatarUrl}
                alt={opponent.username}
                className="h-9 w-9 sm:h-10 sm:w-10 rounded-lg border border-[#25334F]"
              />
              {oppActiveEmote && !muteEmotes && (
                <div
                  className="pointer-events-none absolute -top-2 right-10 z-30 flex items-center gap-1 rounded-xl border border-emerald-500/50 bg-[#0B111E]/95 p-1 shadow-lg"
                  title={getEmoteById(oppActiveEmote.emoteId)?.name}
                >
                  <GlobiEmote
                    emoteId={oppActiveEmote.emoteId}
                    size={48}
                    animate={animationsEnabled}
                  />
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Compact 8-Slot Globi Emote Picker Popover (anchored cleanly under HUD) */}
        {emotePickerOpen && (
          <div className="absolute left-3 top-full mt-2 z-40 w-72 sm:w-80 rounded-xl border border-[#25334F] bg-[#11192B] p-3 shadow-2xl">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Globi Emote Deck
              </span>
              <button
                type="button"
                onClick={() => setEmotePickerOpen(false)}
                className="text-xs text-slate-400 hover:text-white"
              >
                Close
              </button>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {equippedEmotes.map((eid) => {
                const em = getEmoteById(eid);
                return (
                  <button
                    key={eid}
                    type="button"
                    onClick={() => void handleSendEmote(eid)}
                    className="flex flex-col items-center rounded-lg border border-[#25334F] bg-[#0B111E] p-1.5 hover:border-blue-500 transition-colors"
                    title={em ? `${em.name}: ${em.meaning}` : eid}
                  >
                    <GlobiEmote
                      emoteId={eid}
                      size={44}
                      animate={animationsEnabled}
                    />
                    <span className="mt-0.5 truncate w-full text-center text-[9px] text-slate-300">
                      {em?.name.split(' ')[0] ?? eid}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Countdown progress bar */}
        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#0B111E]">
          <div
            className={`h-full transition-all duration-100 ${
              remainingMs <= 5000 ? 'bg-rose-500' : 'bg-blue-500'
            }`}
            style={{ width: `${snap.state === 'ROUND_COMPLETED' ? 0 : progressPct}%` }}
          />
        </div>
      </div>

      {/* Round Reveal Banner (shown during intermission after round ends) */}
      {lastCompleted && (
        <div className="rounded-xl border border-[#25334F] bg-[#182238] p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img
              src={lastCompleted.correctCountry.flagUrl}
              alt={lastCompleted.correctCountry.name}
              className="h-10 w-14 rounded border border-[#25334F] object-cover"
            />
            <div>
              <div className="text-xs uppercase tracking-wider text-slate-400">
                Round {lastCompleted.roundNumber} Answer
              </div>
              <div className="text-lg font-bold text-white">
                {lastCompleted.correctCountry.name}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-6 text-sm font-mono">
            <div className="flex items-center gap-1.5">
              {lastCompleted.playerResults[me.id]?.isCorrect ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              ) : (
                <XCircle className="h-4 w-4 text-rose-400" />
              )}
              <span className="text-slate-300">You:</span>
              <span className="font-bold text-white">
                +{lastCompleted.playerResults[me.id]?.pointsAwarded ?? 0}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              {lastCompleted.playerResults[opponent.id]?.isCorrect ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              ) : (
                <XCircle className="h-4 w-4 text-rose-400" />
              )}
              <span className="text-slate-300">{opponent.username}:</span>
              <span className="font-bold text-white">
                +{lastCompleted.playerResults[opponent.id]?.pointsAwarded ?? 0}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Challenge Interaction Area */}
      {round && round.mode === 'FLAG_ROULETTE' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 rounded-xl border border-[#25334F] bg-[#11192B] p-4">
            <div className="flex items-center gap-4">
              <img
                src={round.flagUrl}
                alt="National flag challenge"
                className="h-20 w-28 sm:h-24 sm:w-36 rounded-lg border border-[#25334F] object-cover shadow"
              />
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-blue-400">
                  <Flag className="h-3.5 w-3.5" /> Identify This Flag
                </div>
                <p className="mt-1 text-sm text-slate-300">
                  Select the matching country on the map below, then lock in your answer.
                </p>
                {selectedMapCountry && (
                  <p className="mt-1 text-xs font-medium text-blue-300">
                    Selected: {selectedMapCountry.name}
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              disabled={!selectedMapCountry || mySubmitted || submitting || snap.state !== 'ACTIVE'}
              onClick={() => void handleLockFlagRoulette()}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Lock className="h-4 w-4" />
              {mySubmitted ? 'Answer Locked' : 'Lock Answer'}
            </button>
          </div>

          <WorldMapPicker
            selectedIso3={selectedMapCountry?.iso3 ?? null}
            onSelectCountry={(c) => setSelectedMapCountry(c)}
            disabled={mySubmitted || snap.state !== 'ACTIVE'}
            revealCorrectIso3={lastCompleted?.correctCountry.iso3 ?? null}
            revealCentroid={lastCompleted?.correctCountry.centroid ?? null}
          />
        </div>
      )}

      {round && round.mode === 'COUNTRY_HANGMAN' && (
        <div className="rounded-xl border border-[#25334F] bg-[#11192B] p-4 sm:p-6">
          <HangmanBoard
            board={round.board}
            disabled={snap.state !== 'ACTIVE'}
            onGuessLetter={async (letter) => {
              const res = await guessHangmanLetter(matchId, round.roundId, letter);
              if (!res.ok) setSubmitError(res.error ?? 'Letter guess failed');
              else setSubmitError(null);
            }}
            onSolveName={async (guess) => {
              const res = await solveHangmanName(matchId, round.roundId, guess);
              if (!res.ok) {
                setSubmitError(res.error ?? 'Solve attempt failed');
                return { correct: false, error: res.error };
              }
              return { correct: res.correct };
            }}
          />
        </div>
      )}

      {round && round.mode === 'BORDER_BATTLE' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <div className="lg:col-span-7">
            <CountrySilhouette silhouette={round.silhouette} className="h-full" />
          </div>

          <div className="lg:col-span-5 rounded-xl border border-[#25334F] bg-[#11192B] p-4 sm:p-5 flex flex-col justify-between space-y-4">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-blue-400">
                Select Matching National Flag
              </div>
              <p className="mt-1 text-xs text-slate-400">
                Tap a flag to immediately lock your answer for this challenge.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {round.choices.map((choice) => {
                const isSelected = selectedChoiceId === choice.choiceId;
                const isRevealedCorrect =
                  lastCompleted?.correctChoiceId === choice.choiceId;
                return (
                  <button
                    key={choice.choiceId}
                    type="button"
                    disabled={mySubmitted || submitting || snap.state !== 'ACTIVE'}
                    onClick={() => void handleLockBorderChoice(choice.choiceId)}
                    className={`group relative overflow-hidden rounded-xl border p-2.5 transition-all ${
                      isRevealedCorrect
                        ? 'border-emerald-500 bg-emerald-500/20 ring-2 ring-emerald-500/50'
                        : isSelected
                        ? 'border-blue-500 bg-blue-500/15 ring-2 ring-blue-500/40'
                        : 'border-[#25334F] bg-[#0B111E] hover:border-blue-400 hover:bg-[#182238]'
                    } disabled:cursor-not-allowed`}
                  >
                    <img
                      src={choice.flagUrl}
                      alt="Flag option"
                      className="w-full aspect-[4/3] rounded object-cover"
                    />
                    {isSelected && (
                      <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-blue-300">
                        <Lock className="h-3 w-3" /> Selected
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {submitError && (
        <div className="flex items-center gap-2 rounded-lg border border-rose-500/40 bg-rose-950/40 px-4 py-2 text-xs text-rose-200">
          <ShieldAlert className="h-4 w-4 text-rose-400" />
          {submitError}
        </div>
      )}
    </div>
  );
}
