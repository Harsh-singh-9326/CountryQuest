'use client';

import { Flame, Lock, Smile, Timer, Volume2, VolumeX, Zap } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { GAME_MODE_META } from '@/shared/constants';
import {
  EMOTE_CATALOG,
  NEW_EMOTE_IDS,
  getEmoteById,
  getUnlockedLaunchEmotes,
} from '@/shared/emotes';
import type { ActiveMatchSnapshot, PlayerSummary } from '@/shared/types';
import { GlobiEmote } from '../emotes/GlobiEmote';
import { playCue } from '../providers/Effects';
import { useSocket } from '../providers/SocketProvider';
import { GameImage } from '../ui/GameImage';

function Clock({
  match,
  mySubmitted,
  pendingLock,
  myIsCorrect,
  clockOffsetMs,
}: {
  match: ActiveMatchSnapshot;
  mySubmitted: boolean;
  pendingLock?: boolean;
  myIsCorrect?: boolean;
  clockOffsetMs: number;
}) {
  const [now, setNow] = useState(() => Date.now());
  const round = match.round;
  const live = match.state === 'ACTIVE';
  const roundStarted = Boolean(round?.startedAt && round.startedAt > 0);
  const lastRoundEnd = match.completedRounds.at(-1);
  const isLockedOrPending = mySubmitted || Boolean(pendingLock);

  const initialWindowRef = useRef<{ roundId: string; ms: number }>({ roundId: '', ms: 20_000 });
  const intermissionWindowRef = useRef<{ roundId: string; ms: number }>({ roundId: '', ms: 4_500 });
  const lastTickSecRef = useRef<number | null>(null);
  const frozenAtMsRef = useRef<{ roundId: string; remainingMs: number } | null>(null);

  useEffect(() => {
    if (!round?.roundId) return;
    initialWindowRef.current = { roundId: round.roundId, ms: round.durationMs || 20_000 };
    lastTickSecRef.current = null;
    frozenAtMsRef.current = null;
  }, [round?.roundId, round?.durationMs]);

  useEffect(() => {
    if (!lastRoundEnd?.roundId || !lastRoundEnd.nextRoundStartsAt) return;
    const span = Math.max(1_000, lastRoundEnd.nextRoundStartsAt - (Date.now() + clockOffsetMs));
    intermissionWindowRef.current = { roundId: lastRoundEnd.roundId, ms: span };
  }, [lastRoundEnd?.roundId, lastRoundEnd?.nextRoundStartsAt, clockOffsetMs]);

  useEffect(() => {
    let rafId = 0;
    let intervalId: ReturnType<typeof setInterval> | undefined;
    const isReduced = document.documentElement.classList.contains('still');

    const update = () => {
      setNow(Date.now());
      if (!isReduced) {
        rafId = requestAnimationFrame(update);
      }
    };

    if (isReduced) {
      setNow(Date.now());
      intervalId = setInterval(() => setNow(Date.now()), 200);
    } else {
      rafId = requestAnimationFrame(update);
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      if (intervalId) clearInterval(intervalId);
    };
  }, [live, round?.roundId, match.state]);

  const serverNow = now + clockOffsetMs;
  const liveRemainingMs =
    live && round
      ? roundStarted
        ? Math.max(0, round.endsAt - serverNow)
        : round.durationMs || 20_000
      : 0;
  if (isLockedOrPending && round?.roundId && frozenAtMsRef.current?.roundId !== round.roundId) {
    frozenAtMsRef.current = { roundId: round.roundId, remainingMs: liveRemainingMs };
  }
  const frozen = frozenAtMsRef.current;
  const rawRemainingMs =
    isLockedOrPending && frozen && frozen.roundId === round?.roundId
      ? frozen.remainingMs
      : liveRemainingMs;
  const secondsCeil = Math.ceil(rawRemainingMs / 1000);
  const expired = live && roundStarted && rawRemainingMs <= 0;
  const isHurriedCap = Boolean(
    live && roundStarted && round && match.submittedPlayerIds.length > 0 && liveRemainingMs <= 5_200,
  );
  const isUrgent = Boolean(
    live && roundStarted && !isLockedOrPending && secondsCeil > 0 && secondsCeil <= 4,
  );
  const isWarning = Boolean(
    live && roundStarted && !isLockedOrPending && secondsCeil > 4 && secondsCeil <= 8,
  );

  // Play countdown tick ONLY when active, round started, NOT locked/pending, and in the final 3 seconds
  useEffect(() => {
    if (!live || !roundStarted || isLockedOrPending || secondsCeil <= 0 || secondsCeil > 3) return;
    if (lastTickSecRef.current !== secondsCeil) {
      lastTickSecRef.current = secondsCeil;
      playCue('tick');
    }
  }, [live, roundStarted, isLockedOrPending, secondsCeil]);

  const nextRoundMs =
    !live && lastRoundEnd?.nextRoundStartsAt
      ? Math.max(0, lastRoundEnd.nextRoundStartsAt - serverNow)
      : 0;
  const totalIntermissionMs =
    lastRoundEnd?.roundId && intermissionWindowRef.current.roundId === lastRoundEnd.roundId
      ? intermissionWindowRef.current.ms
      : 4_500;

  // Progress bar fraction
  let barScale = 0;
  if (live && round) {
    const denom =
      initialWindowRef.current.roundId === round.roundId
        ? initialWindowRef.current.ms
        : round.durationMs || 20_000;
    barScale = roundStarted ? Math.max(0, Math.min(1, rawRemainingMs / Math.max(1, denom))) : 1;
  } else if (!live && lastRoundEnd?.nextRoundStartsAt) {
    barScale = Math.max(0, Math.min(1, nextRoundMs / Math.max(1, totalIntermissionMs)));
  }

  let statusColor = '#ffdb59';
  if (live && !roundStarted) {
    statusColor = '#93c5fd';
  } else if (isLockedOrPending && live) {
    statusColor = myIsCorrect === false ? '#fda4af' : '#34d399';
  } else if (expired) {
    statusColor = '#fb7185';
  } else if (isUrgent) {
    statusColor = '#fb7185';
  } else if (isWarning) {
    statusColor = '#fbbf24';
  } else if (!live) {
    statusColor = '#7dd3fc';
  }

  return (
    <div className="clock flex flex-col items-center" style={{ color: statusColor }}>
      <span className="text-[11px] sm:text-xs font-extrabold uppercase tracking-wider text-slate-200">
        Round {match.currentRoundNumber} / {match.totalRounds}
      </span>

      {live ? (
        !roundStarted ? (
          <div className="my-0.5 flex flex-col items-center">
            <b className="tabular-nums leading-none text-sky-300">
              {((round?.durationMs || 20_000) / 1000).toFixed(0)}s
            </b>
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-sky-200">
              Preparing…
            </span>
          </div>
        ) : isLockedOrPending ? (
          <div className="my-0.5 flex flex-col items-center">
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/50 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-extrabold text-emerald-300">
              <Lock className="h-3 w-3" />
              {mySubmitted ? 'Locked' : 'Locking…'}
            </span>
            <span className="mt-0.5 text-[11px] font-mono font-bold text-slate-300 tabular-nums">
              Rival clock: {(liveRemainingMs / 1000).toFixed(1)}s
            </span>
          </div>
        ) : (
          <div className="flex flex-col items-center">
            <b
              className={`tabular-nums leading-none ${isUrgent ? 'animate-pulse scale-105' : ''}`}
              aria-live="off"
            >
              {expired ? '0.0s' : `${(rawRemainingMs / 1000).toFixed(1)}s`}
            </b>
            {expired ? (
              <span className="text-[10px] font-black uppercase tracking-wider text-rose-300">
                Time&apos;s Up!
              </span>
            ) : isHurriedCap ? (
              <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-amber-300">
                <Zap className="h-3 w-3" /> Final Sprint!
              </span>
            ) : null}
          </div>
        )
      ) : (
        <div className="my-0.5 flex flex-col items-center">
          <b className="tabular-nums leading-none text-sky-300">
            {match.currentRoundNumber === match.totalRounds
              ? 'FINAL'
              : `Next ${Math.max(1, Math.ceil(nextRoundMs / 1000))}s`}
          </b>
          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-300">
            <Timer className="h-3 w-3" />
            {match.currentRoundNumber === match.totalRounds ? 'Tallying Match' : 'Round Complete'}
          </span>
        </div>
      )}

      {/* Smooth GPU-scaled bottom bar inside HUD */}
      <div className="clock-track">
        <div
          style={{
            width: '100%',
            transform: `scaleX(${barScale.toFixed(4)})`,
            transformOrigin: 'left center',
            transition: 'none',
          }}
        />
      </div>
    </div>
  );
}

function Emotes({ matchId }: { matchId: string }) {
  const { sendEmote, equippedEmotes, muteEmotes, setMuteEmotes } = useSocket();
  const [open, setOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [cool, setCool] = useState(0);
  const allUnlocked = getUnlockedLaunchEmotes().sort(
    (a, b) => Number(NEW_EMOTE_IDS.has(b.id)) - Number(NEW_EMOTE_IDS.has(a.id)),
  );

  useEffect(() => {
    if (!cool) return;
    const timer = setTimeout(() => setCool(cool - 1), 1000);
    return () => clearTimeout(timer);
  }, [cool]);

  async function fire(id: string) {
    setOpen(false);
    const res = await sendEmote(matchId, id);
    setCool(res.ok ? 3 : Math.ceil((res.retryAfterMs || 0) / 1000));
  }

  return (
    <div className="relative flex items-center gap-1.5">
      <div className="hidden md:flex items-center gap-1">
        {equippedEmotes.slice(0, 4).map((id) => (
          <button
            key={id}
            type="button"
            title={getEmoteById(id)?.name}
            disabled={cool > 0}
            onClick={() => void fire(id)}
            className="inline-flex rounded-lg border border-[#41467e] bg-[#121742] p-1 hover:border-amber-300 hover:bg-[#1a225c] transition-transform active:scale-95"
          >
            <GlobiEmote emoteId={id} size={26} animate={false} />
          </button>
        ))}
      </div>
      <button
        type="button"
        className="flex items-center gap-1.5 rounded-lg border border-[#4b56a0] bg-[#272f75] px-2.5 py-1 text-xs sm:text-sm font-bold text-amber-300 hover:bg-[#343e96] whitespace-nowrap"
        aria-expanded={open}
        aria-label="Open emote picker"
        onClick={() => setOpen(!open)}
      >
        <Smile size={16} />
        <span>{cool ? `${cool}s` : 'Emotes'}</span>
      </button>
      {open && (
        <div className="reactions space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => setShowAll(false)}
                className={`rounded px-2.5 py-1 min-h-0 ${
                  !showAll ? 'bg-amber-400 text-slate-950' : 'bg-[#121742] text-slate-300'
                }`}
              >
                My Deck (8)
              </button>
              <button
                type="button"
                onClick={() => setShowAll(true)}
                className={`rounded px-2.5 py-1 min-h-0 ${
                  showAll ? 'bg-amber-400 text-slate-950' : 'bg-[#121742] text-slate-300'
                }`}
              >
                All {allUnlocked.length}
              </button>
            </div>
            <button
              type="button"
              onClick={() => setMuteEmotes(!muteEmotes)}
              className="inline-flex items-center gap-1 rounded px-2 py-1 bg-[#121742] text-slate-300 hover:text-white"
              title={muteEmotes ? 'Unmute opponent emotes' : 'Mute opponent emotes'}
            >
              {muteEmotes ? <VolumeX size={13} /> : <Volume2 size={13} />}
              {muteEmotes ? 'Muted' : 'Mute'}
            </button>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {(showAll ? allUnlocked.map((e) => e.id) : equippedEmotes).map((id) => {
              const def = getEmoteById(id) ?? EMOTE_CATALOG.find((e) => e.id === id);
              const isNew = NEW_EMOTE_IDS.has(id);
              return (
                <button
                  key={id}
                  type="button"
                  title={def?.name}
                  disabled={cool > 0}
                  onClick={() => void fire(id)}
                  className="relative flex flex-col items-center rounded-lg p-1 hover:bg-white/10"
                >
                  {isNew && (
                    <span className="absolute right-0.5 top-0.5 rounded bg-amber-400 px-1 text-[8px] font-extrabold text-slate-950">
                      NEW
                    </span>
                  )}
                  <GlobiEmote emoteId={id} size={50} />
                  <span className="mt-0.5 max-w-full truncate text-[9px] font-semibold text-slate-200">
                    {def?.name ?? id}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export function MatchHud({
  match,
  me,
  other,
  pendingLock = false,
  onLeave,
}: {
  match: ActiveMatchSnapshot;
  me: PlayerSummary;
  other: PlayerSummary;
  pendingLock?: boolean;
  onLeave: () => void;
}) {
  const socketCtx = useSocket();
  const { activeEmotesByPlayer, lastAnswerFeedback } = socketCtx;
  const clockOffsetMs = (socketCtx as { clockOffsetMs?: number }).clockOffsetMs ?? 0;
  const [pointDeltaByPlayer, setPointDeltaByPlayer] = useState<Record<string, number>>({});
  const prevScoresRef = useRef<Record<string, number>>({});

  useEffect(() => {
    const diffs: Record<string, number> = {};
    for (const p of [me, other]) {
      const prev = prevScoresRef.current[p.id] ?? 0;
      const curr = match.scores[p.id] ?? 0;
      if (curr > prev) {
        diffs[p.id] = curr - prev;
      }
      prevScoresRef.current[p.id] = curr;
    }
    if (Object.keys(diffs).length > 0) {
      setPointDeltaByPlayer(diffs);
      const t = setTimeout(() => setPointDeltaByPlayer({}), 1800);
      return () => clearTimeout(t);
    }
  }, [match.scores, me, other]);

  const mySubmitted = match.submittedPlayerIds.includes(me.id);
  const myFeedbackIsCorrect =
    match.round && lastAnswerFeedback?.roundId === match.round.roundId
      ? lastAnswerFeedback.isCorrect
      : (match as { ownAnswerCorrect?: boolean }).ownAnswerCorrect;

  // Compute current consecutive correct streak for human player
  let streak = 0;
  for (let i = match.completedRounds.length - 1; i >= 0; i -= 1) {
    if (match.completedRounds[i].playerResults[me.id]?.isCorrect) streak += 1;
    else break;
  }

  function score(p: PlayerSummary, alignRight: boolean) {
    const emote = activeEmotesByPlayer[p.id];
    const emoteDef = emote ? getEmoteById(emote.emoteId) : null;
    const correctCount = match.completedRounds.filter((r) => r.playerResults[p.id]?.isCorrect).length;
    const battlePts = match.scores[p.id] ?? 0;
    const gainedNow = pointDeltaByPlayer[p.id];

    return (
      <div className="player relative">
        <div className="portrait">
          <GameImage
            src={p.avatarUrl}
            alt={p.username}
            fallbackKind="avatar"
            className="h-8 w-8 sm:h-12 sm:w-12 rounded-xl border border-[#495494] bg-[#10163b]"
          />
        </div>
        <div className="min-w-0">
          <div className={`flex items-center gap-1.5 ${alignRight ? 'justify-end' : ''}`}>
            {p.flagUrl && (
              <GameImage
                src={p.flagUrl}
                alt={p.countryName ?? 'Flag'}
                title={p.countryName}
                className="h-4 w-5 rounded-[3px] border border-[#3a4379] bg-[#0b1129]"
              />
            )}
            <span className="truncate text-xs sm:text-sm font-extrabold text-white" title={p.username}>
              {p.isAi ? `AI · ${p.username}` : p.username}
            </span>
          </div>

          <div className={`flex items-baseline gap-1.5 whitespace-nowrap ${alignRight ? 'justify-end' : ''}`}>
            <b key={correctCount} className="tabular-nums">{correctCount}</b>
            <span className="text-[11px] font-bold text-slate-300">
              / {match.totalRounds}
            </span>
            {match.submittedPlayerIds.includes(p.id) && (
              <Lock className="inline text-emerald-300" size={14} aria-label="Submitted" />
            )}
            {gainedNow && (
              <span className="animate-bounce rounded bg-emerald-500/25 border border-emerald-400/50 px-1.5 py-0.5 text-[10px] font-mono font-black text-emerald-300">
                +{gainedNow}
              </span>
            )}
          </div>

          <div className="text-[11px] font-mono font-bold text-sky-300/90 tabular-nums" title="Points break ties in correct answers">
            {battlePts} pts
          </div>
        </div>

        {emote && (
          <div
            className={`emote-bubble ${alignRight ? 'right-0' : 'left-0'}`}
            role="status"
            aria-label={`${p.username} reacted ${emoteDef?.name ?? emote.emoteId}`}
          >
            <GlobiEmote emoteId={emote.emoteId} size={84} />
            <span>{emoteDef?.name ?? emote.emoteId}</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <section className="hud">
      <div className="toolbar">
        <Emotes matchId={match.matchId} />
        <div className="flex items-center gap-2">
          <strong>{GAME_MODE_META[match.mode].label}</strong>
          {streak >= 2 && (
            <span
              className="hidden sm:inline-flex items-center gap-1 rounded-full border border-amber-400/50 bg-amber-500/20 px-2 py-0.5 text-[11px] font-extrabold text-amber-200"
              title={`${streak} correct in a row!`}
            >
              <Flame className="h-3 w-3 text-amber-400" /> {streak} Streak
            </span>
          )}
        </div>
        <button type="button" onClick={onLeave} className="text-rose-300 font-bold hover:text-rose-200 whitespace-nowrap">
          Forfeit
        </button>
      </div>

      <div className="scores">
        {score(me, false)}
        <div className="flex flex-col items-center gap-1.5">
          <Clock
            match={match}
            mySubmitted={mySubmitted}
            pendingLock={pendingLock}
            myIsCorrect={myFeedbackIsCorrect}
            clockOffsetMs={clockOffsetMs}
          />
          <div className="flex items-center gap-1.5" aria-label="Round progression 1 to 5">
            {Array.from({ length: match.totalRounds }, (_, idx) => {
              const rNum = idx + 1;
              const completed = match.completedRounds.find((r) => r.roundNumber === rNum);
              const myRes = completed?.playerResults[me.id];
              const isCurrent = match.state === 'ACTIVE' && match.currentRoundNumber === rNum;
              const pillClass = completed
                ? completed.roundWinnerId === me.id
                  ? 'border-emerald-300 bg-emerald-500 text-slate-950 font-black'
                  : myRes?.isCorrect
                    ? 'border-teal-300 bg-teal-500/80 text-slate-950 font-black'
                    : 'border-rose-400 bg-rose-500/80 text-white font-bold'
                : isCurrent
                  ? 'border-amber-300 bg-amber-400 text-slate-950 font-black scale-110 ring-2 ring-amber-300/40'
                  : 'border-[#41467e] bg-[#121742] text-slate-400';
              return (
                <span
                  key={rNum}
                  title={
                    completed
                      ? `Round ${rNum}: ${completed.correctCountry.name}`
                      : `Round ${rNum}`
                  }
                  className={`inline-flex h-6 w-6 items-center justify-center rounded-full border text-xs transition-all ${pillClass}`}
                >
                  {completed ? (myRes?.isCorrect ? '✓' : '✗') : rNum}
                </span>
              );
            })}
          </div>
        </div>
        {score(other, true)}
      </div>

      {match.opponentDisconnected && (
        <p className="text-center text-amber-200 pb-2 text-xs sm:text-sm font-bold">
          Opponent disconnected · 15s reconnect grace running
        </p>
      )}
    </section>
  );
}
