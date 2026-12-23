'use client';

import {
  CheckCircle2,
  Clock,
  Flag,
  Keyboard,
  Lock,
  Map as MapIcon,
  ShieldAlert,
  Sparkles,
  Timer,
  XCircle,
  Zap,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { GAME_MODES, GAME_MODE_META } from '@/shared/constants';
import type {
  ActiveMatchSnapshot,
  GameMode,
  PlayerRoundResult,
  PlayerSummary,
  RoundEndPayload,
} from '@/shared/types';
import { QuickPlayCard } from '../auth/QuickPlayCard';
import { useAuth } from '../providers/AuthProvider';
import { playCue } from '../providers/Effects';
import { useSocket } from '../providers/SocketProvider';
import { GameImage } from '../ui/GameImage';
import { CountrySilhouette } from './CountrySilhouette';
import { HangmanBoard } from './HangmanBoard';
import { WorldMapPicker } from './LazyMap';
import { MatchHud } from './MatchHud';
import { MatchResultView } from './MatchResultView';

const MODE_ICONS: Record<GameMode, typeof Flag> = {
  FLAG_ROULETTE: Flag,
  COUNTRY_HANGMAN: Keyboard,
  BORDER_BATTLE: MapIcon,
};

const MODE_ART: Record<GameMode, string> = {
  FLAG_ROULETTE: '/art/mode-flag-roulette.svg',
  COUNTRY_HANGMAN: '/art/mode-country-hangman.svg',
  BORDER_BATTLE: '/art/mode-border-battle.svg',
};

function ConfirmExitDialog({
  open,
  title,
  body,
  confirmLabel,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => Promise<void>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) ref.current?.showModal();
    else ref.current?.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="pop"
      aria-label={title}
      onCancel={onCancel}
      onClick={(e) => {
        if (e.target === ref.current) onCancel();
      }}
    >
      <section className="space-y-4 p-6 text-center">
        <h2>{title}</h2>
        <p className="text-sm text-slate-200">{body}</p>
        <div className="flex flex-col sm:flex-row justify-center gap-3 pt-2">
          <button type="button" className="mini" disabled={busy} onClick={onCancel}>
            Keep Playing
          </button>
          <button
            type="button"
            className="mini bg-rose-700"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onConfirm();
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? 'Leaving…' : confirmLabel}
          </button>
        </div>
      </section>
    </dialog>
  );
}

function ModeSpinIntro({
  match,
  me,
  other,
}: {
  match: ActiveMatchSnapshot;
  me: PlayerSummary;
  other: PlayerSummary;
}) {
  const { leaveMatch, sendReady, connectionStatus } = useSocket();
  const [spinIdx, setSpinIdx] = useState(() => Math.max(0, GAME_MODES.indexOf(match.mode)));
  const [landed, setLanded] = useState(true);
  const [isMysteryRoll, setIsMysteryRoll] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (connectionStatus === 'connected' && !me.ready) {
      void sendReady(match.matchId, true);
    }
  }, [connectionStatus, match.matchId, me.ready, sendReady]);

  // Only spin when mystery/random mode was chosen (or online matchmaking)
  useEffect(() => {
    const targetIdx = Math.max(0, GAME_MODES.indexOf(match.mode));
    let requestedMode = 'RANDOM';
    try {
      requestedMode = sessionStorage.getItem('cc_requested_mode') || (match.isAiMatch ? match.mode : 'RANDOM');
    } catch {}

    const shouldSpin =
      requestedMode === 'RANDOM' && !document.documentElement.classList.contains('still');

    if (!shouldSpin) {
      setSpinIdx(targetIdx);
      setLanded(true);
      setIsMysteryRoll(false);
      playCue('start');
      return;
    }

    setIsMysteryRoll(true);
    setLanded(false);
    let step = 0;
    const totalSteps = 10 + targetIdx;
    const timer = setInterval(() => {
      step += 1;
      setSpinIdx(step % GAME_MODES.length);
      playCue('tap');
      if (step >= totalSteps) {
        clearInterval(timer);
        setSpinIdx(targetIdx);
        setLanded(true);
        playCue('start');
      }
    }, 95);

    return () => clearInterval(timer);
  }, [match.matchId, match.mode, match.isAiMatch]);

  useEffect(() => {
    if (match.mode === 'FLAG_ROULETTE') {
      void import('./WorldMapPicker');
      void fetch('/geo/countries.geojson', { cache: 'force-cache' }).catch(() => {});
      void fetch('/geo/countries-lite.json', { cache: 'force-cache' }).catch(() => {});
    }
  }, [match.mode]);

  const highlightedMode = landed ? match.mode : GAME_MODES[spinIdx];
  const mode = GAME_MODE_META[match.mode];

  function badge(p: PlayerSummary) {
    return (
      <div className="min-w-0 space-y-2">
        <GameImage
          src={p.avatarUrl}
          alt={p.username}
          fallbackKind="avatar"
          className="w-16 h-16 sm:w-20 sm:h-20 mx-auto rounded-2xl border-2 border-[#475394] bg-[#0e1438]"
        />
        <div className="flex items-center justify-center gap-1.5 text-base sm:text-lg font-extrabold text-white">
          {p.flagUrl && (
            <GameImage
              src={p.flagUrl}
              title={p.countryName}
              alt={p.countryName ?? 'Flag'}
              className="h-4 w-6 rounded-[3px] border border-[#3a4379] bg-[#0b1129] shrink-0"
            />
          )}
          <span className="truncate">{p.username}</span>
        </div>
        <p className="capitalize text-xs sm:text-sm text-slate-300">
          {p.isAi ? `${p.aiDifficulty} AI` : `${p.rating} Elo · ${p.tier}`}
        </p>
      </div>
    );
  }

  return (
    <section className="lobby mx-auto mt-6 sm:mt-8 w-[94%] max-w-2xl rounded-2xl bg-[#11192B] p-4 sm:p-8 space-y-5 text-center">
      <p className="text-amber-300 text-xs sm:text-sm font-bold uppercase tracking-wider">
        {match.isAiMatch ? 'AI Practice' : '1v1 Online Duel'} · 5 Rounds · 20s Each
      </p>

      <div className="versus">
        {badge(me)}
        <b>VS</b>
        {badge(other)}
      </div>

      <div className="space-y-3 rounded-xl border border-[#424b87] bg-[#121742] p-4">
        <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-300">
          <Sparkles className="h-4 w-4" />
          {isMysteryRoll && !landed
            ? 'Spinning Mystery Mode...'
            : landed
              ? 'Challenge Brief'
              : 'Mode Locked'}
        </div>

        <div className="grid grid-cols-3 gap-2">
          {GAME_MODES.map((m) => {
            const Icon = MODE_ICONS[m];
            const active = highlightedMode === m;
            const locked = landed && match.mode === m;
            return (
              <div
                key={m}
                className={`rounded-xl border p-2.5 sm:p-3 transition-all flex flex-col items-center gap-1.5 ${
                  locked
                    ? 'border-emerald-400 bg-emerald-500/20 ring-2 ring-emerald-400/50 scale-[1.03]'
                    : active
                      ? 'border-amber-300 bg-indigo-700/50 scale-[1.02]'
                      : 'border-[#2d356b] bg-[#0e1233] opacity-50'
                }`}
              >
                <Icon className="h-5 w-5 text-white" />
                <span className="text-xs sm:text-sm font-extrabold text-white leading-tight">
                  {GAME_MODE_META[m].label}
                </span>
              </div>
            );
          })}
        </div>

        {landed && (
          <div className="pt-2 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center text-left rounded-xl border border-[#2c386e] bg-[#0c1136] p-3">
            <div className="sm:col-span-5">
              <img
                src={MODE_ART[match.mode]}
                alt={mode.label}
                className="w-full h-24 sm:h-28 object-contain rounded-lg"
              />
            </div>
            <div className="sm:col-span-7 space-y-1 text-center sm:text-left">
              <h1 className="text-xl sm:text-2xl font-bold text-white">{mode.label}</h1>
              <p className="text-xs sm:text-sm text-slate-300">{mode.rules}</p>
            </div>
          </div>
        )}
      </div>

      <p role="status" className="text-sm font-bold text-emerald-300">
        {match.countdownEndsAt ? 'Starting Round 1...' : 'Preparing synchronized arena...'}
      </p>

      <button type="button" className="p-2 text-xs underline text-slate-400" onClick={() => setConfirmOpen(true)}>
        Cancel &amp; Leave
      </button>

      {error && <p role="alert">{error}</p>}

      <ConfirmExitDialog
        open={confirmOpen}
        title="Leave Match?"
        body="Leave before Round 1 begins? You will return to the main arena."
        confirmLabel="Yes, Leave"
        onCancel={() => setConfirmOpen(false)}
        onConfirm={async () => {
          const res = await leaveMatch(match.matchId);
          setConfirmOpen(false);
          if (!res.ok) setError(res.error || 'Try again');
        }}
      />
    </section>
  );
}

export function MatchArena({ matchId }: { matchId: string }) {
  const { user, loading } = useAuth();
  const { activeMatch, connectionStatus, requestReconnectSnapshot, cancelledNotice } = useSocket();
  const [missing, setMissing] = useState(false);
  const match = activeMatch?.matchId === matchId ? activeMatch : null;

  useEffect(() => {
    if (!match && connectionStatus === 'connected') {
      let current = true;
      void requestReconnectSnapshot(matchId).then((s) => {
        if (current) setMissing(!s);
      });
      return () => {
        current = false;
      };
    }
  }, [match, matchId, connectionStatus, requestReconnectSnapshot]);

  if (loading) return null;

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12">
        <QuickPlayCard
          title="Enter Your Name to Join Match"
          subtitle="No signup required."
          ctaLabel="Join Match"
        />
      </div>
    );
  }

  if (!match || match.state === 'CANCELLED') {
    return (
      <div className="text-center py-12 space-y-4">
        <p>
          {match
            ? cancelledNotice?.message || 'Match cancelled'
            : missing
              ? 'Match unavailable or expired.'
              : 'Connecting to match…'}
        </p>
        <Link href={match?.isAiMatch ? '/play-ai' : '/'} className="mini mx-auto w-fit">
          Back to play
        </Link>
        {missing && (
          <Link className="block underline" href="/history">
            Ranked history
          </Link>
        )}
      </div>
    );
  }

  if (match.finalResult) return <MatchResultView result={match.finalResult} />;

  const me = match.players.find((p) => p.id === user.id);
  const other = me ? match.players.find((p) => p.id !== me.id) : undefined;
  if (!me || !other) {
    return (
      <div className="text-center py-12 space-y-4">
        <p>You are not a participant in this match.</p>
        <Link href="/play" className="mini mx-auto w-fit">
          Back to play
        </Link>
      </div>
    );
  }

  if (['MATCHED', 'READY', 'COUNTDOWN'].includes(match.state)) {
    return <ModeSpinIntro match={match} me={me} other={other} />;
  }

  return <Battle key={matchId} snap={match} me={me} opponent={other} />;
}

function roundFeedback(result: PlayerRoundResult, mode: GameMode) {
  const points = `+${result.pointsAwarded} pts`;
  if (result.isCorrect) return `✓ Correct (${points})`;
  if (mode === 'COUNTRY_HANGMAN') return `✗ Unsolved (${points})`;
  return result.submitted ? '✗ Incorrect (0 pts)' : '⏱ Time Expired (0 pts)';
}

function resolveCountryLabel(
  label: string | null | undefined,
  countryNames: Record<string, string>,
): string | null {
  if (!label) return null;
  const upper = label.trim().toUpperCase();
  return countryNames[upper] || label;
}

function RoundResultRevealPanel({
  completed,
  me,
  opponent,
  countryNames,
  totalRounds,
  clockOffsetMs,
}: {
  completed: RoundEndPayload;
  me: PlayerSummary;
  opponent: PlayerSummary;
  countryNames: Record<string, string>;
  totalRounds: number;
  clockOffsetMs: number;
}) {
  const result = completed.playerResults[me.id];
  const oppResult = completed.playerResults[opponent.id];
  const [msLeft, setMsLeft] = useState(() =>
    completed.nextRoundStartsAt
      ? Math.max(0, completed.nextRoundStartsAt - (Date.now() + clockOffsetMs))
      : 0,
  );

  useEffect(() => {
    if (!completed.nextRoundStartsAt) return;
    const id = setInterval(() => {
      setMsLeft(
        Math.max(0, (completed.nextRoundStartsAt ?? 0) - (Date.now() + clockOffsetMs)),
      );
    }, 100);
    return () => clearInterval(id);
  }, [completed.nextRoundStartsAt, clockOffsetMs]);

  if (!result || !oppResult) return null;

  const wonRound = completed.roundWinnerId === me.id;
  const lostRound = completed.roundWinnerId === opponent.id;
  const myPickName = resolveCountryLabel(result.submittedAnswerLabel, countryNames);
  const oppPickName = resolveCountryLabel(oppResult.submittedAnswerLabel, countryNames);

  const countryRegion = (completed.correctCountry as { region?: string }).region;
  const headline = wonRound
    ? `You Won Round ${completed.roundNumber}!`
    : lostRound
      ? `${opponent.username} Took Round ${completed.roundNumber}`
      : result.isCorrect && oppResult.isCorrect
        ? `Round ${completed.roundNumber} Tied — Both Correct!`
        : `Round ${completed.roundNumber} Draw — Neither Scored`;

  const bannerTone = result.isCorrect
    ? 'border-emerald-400 bg-gradient-to-br from-emerald-950/95 via-[#11192B] to-[#0f1c3a]'
    : result.submitted
      ? 'border-rose-400/90 bg-gradient-to-br from-rose-950/90 via-[#11192B] to-[#131838]'
      : 'border-amber-400/90 bg-gradient-to-br from-amber-950/85 via-[#11192B] to-[#131838]';

  return (
    <div
      className={`rounded-2xl border-2 p-4 sm:p-5 space-y-3.5 shadow-xl ${bannerTone}`}
      role="status"
      aria-live="polite"
    >
      {/* Headline & Next Round Timer */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {result.isCorrect ? (
            <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
          ) : result.submitted ? (
            <XCircle className="h-5 w-5 text-rose-400 shrink-0" />
          ) : (
            <Clock className="h-5 w-5 text-amber-400 shrink-0" />
          )}
          <span className="text-base sm:text-lg font-black text-white">{headline}</span>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/40 bg-sky-950/60 px-3 py-1 text-xs font-mono font-bold text-sky-200 tabular-nums">
          <Timer className="h-3.5 w-3.5" />
          {completed.roundNumber >= totalRounds
            ? 'Opening Final Summary…'
            : `Next round in ${Math.max(1, Math.ceil(msLeft / 1000))}s`}
        </span>
      </div>

      {/* Answer Reveal + Your Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center rounded-xl border border-[#2c386e] bg-[#0B111E]/90 p-3.5">
        <div className="md:col-span-6 flex items-center gap-3.5">
          <GameImage
            src={completed.correctCountry.flagUrl}
            alt={completed.correctCountry.name}
            className="h-14 w-20 sm:h-16 sm:w-24 rounded-lg border-2 border-emerald-400/70 bg-[#121742] shrink-0"
          />
          <div className="min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
              Correct Country{countryRegion ? ` · ${countryRegion}` : ''}
            </div>
            <div className="text-lg sm:text-xl font-black text-white truncate">
              {completed.correctCountry.name}
            </div>
            {!result.isCorrect && completed.mode !== 'COUNTRY_HANGMAN' && (
              <div className="text-xs text-rose-300 mt-0.5">
                {myPickName ? `Your pick: ${myPickName}` : 'No answer locked before timer expired'}
              </div>
            )}
            {result.isCorrect && result.responseTimeMs !== null && (
              <div className="text-xs text-emerald-200/90 mt-0.5">
                Answered in {(result.responseTimeMs / 1000).toFixed(2)}s
              </div>
            )}
          </div>
        </div>

        {/* Points Breakdown & Rival Comparison */}
        <div className="md:col-span-6 flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono">
            <span className="rounded bg-[#18224a] border border-[#3a4784] px-2 py-0.5 font-bold text-white">
              You: +{result.pointsAwarded} pts
            </span>
            {result.basePoints > 0 && (
              <span className="rounded bg-emerald-500/15 border border-emerald-500/40 px-2 py-0.5 text-emerald-300">
                Base +{result.basePoints}
              </span>
            )}
            {result.firstBonus > 0 && (
              <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 border border-amber-400/50 px-2 py-0.5 text-amber-200">
                <Zap className="h-3 w-3" /> First +{result.firstBonus}
              </span>
            )}
            {result.speedBonus > 0 && (
              <span className="rounded bg-sky-500/20 border border-sky-400/40 px-2 py-0.5 text-sky-200">
                Speed +{result.speedBonus}
              </span>
            )}
          </div>

          <div className="text-xs text-slate-300 flex flex-wrap items-center gap-x-2">
            <span className="font-bold text-slate-200">{opponent.username}:</span>
            <span className={oppResult.isCorrect ? 'text-sky-300 font-semibold' : 'text-slate-400'}>
              {roundFeedback(oppResult, completed.mode)}
            </span>
            {oppPickName && completed.mode !== 'COUNTRY_HANGMAN' && (
              <span className="text-slate-400">({oppPickName})</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Battle({
  snap,
  me,
  opponent,
}: {
  snap: ActiveMatchSnapshot;
  me: PlayerSummary;
  opponent: PlayerSummary;
}) {
  const socketCtx = useSocket();
  const {
    submitAnswer,
    guessHangmanLetter,
    solveHangmanName,
    leaveMatch,
    connectionStatus,
    lastAnswerFeedback,
  } = socketCtx;
  const sendRoundReady = (
    socketCtx as { sendRoundReady?: (matchId: string, roundId: string) => Promise<boolean> }
  ).sendRoundReady;
  const clockOffsetMs = (socketCtx as { clockOffsetMs?: number }).clockOffsetMs ?? 0;

  const [selectedMapCountry, setSelectedMapCountry] = useState<{
    iso3: string;
    name: string;
  } | null>(null);
  const [selectedChoiceId, setSelectedChoiceId] = useState<string | null>(null);
  const [countryNames, setCountryNames] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [forfeitOpen, setForfeitOpen] = useState(false);
  const [roundBannerVisible, setRoundBannerVisible] = useState(false);
  const [mapReadyOrFallback, setMapReadyOrFallback] = useState(false);
  const [assetsError, setAssetsError] = useState<string | null>(null);
  const readySentRoundRef = useRef<string | null>(null);

  const { matchId, round } = snap;
  const roundStarted = Boolean(round?.startedAt && round.startedAt > 0);
  const isPreparingRound = Boolean(snap.state === 'ACTIVE' && round && !roundStarted);
  const lastCompleted = snap.state === 'ROUND_COMPLETED' ? snap.completedRounds.at(-1) : undefined;
  const previousCompleted = snap.state === 'ACTIVE' ? snap.completedRounds.at(-1) : undefined;
  const result = lastCompleted?.playerResults[me.id];
  const ownCorrectFromSnap = (snap as { ownAnswerCorrect?: boolean }).ownAnswerCorrect;
  const myFeedback =
    round && lastAnswerFeedback?.roundId === round.roundId
      ? lastAnswerFeedback
      : ownCorrectFromSnap !== undefined
        ? { isCorrect: ownCorrectFromSnap }
        : null;
  const mySubmitted = snap.submittedPlayerIds.includes(me.id);
  const disabled =
    !roundStarted ||
    mySubmitted ||
    submitting ||
    snap.state !== 'ACTIVE' ||
    connectionStatus !== 'connected';

  useEffect(() => {
    fetch('/api/countries', { cache: 'force-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d?.countries) return;
        const lookup: Record<string, string> = {};
        for (const c of d.countries as Array<{ iso3: string; name: string }>) {
          lookup[c.iso3.toUpperCase()] = c.name;
        }
        setCountryNames(lookup);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    setSelectedMapCountry(null);
    setSelectedChoiceId(null);
    setSubmitError(null);
    setSubmitting(false);
    setAssetsError(null);
    readySentRoundRef.current = null;
  }, [round?.roundId]);

  // Codex round:prepare protocol: decode required flag assets & map before emitting round:ready
  useEffect(() => {
    if (!round?.roundId || roundStarted || !sendRoundReady || readySentRoundRef.current === round.roundId) {
      return;
    }

    let cancelled = false;
    const urls: string[] =
      round.mode === 'FLAG_ROULETTE'
        ? [round.flagUrl]
        : round.mode === 'BORDER_BATTLE'
          ? round.choices.map((c) => c.flagUrl)
          : [];

    const decodeImage = (url: string) =>
      new Promise<void>((resolve, reject) => {
        const img = new window.Image();
        img.onload = () => {
          if (typeof img.decode === 'function') {
            img.decode().then(() => resolve()).catch(() => resolve());
          } else {
            resolve();
          }
        };
        img.onerror = () => reject(new Error(`Failed to load ${url}`));
        img.src = url;
      });

    const loadAll = async () => {
      if (round.mode === 'FLAG_ROULETTE' && !mapReadyOrFallback) {
        return;
      }
      try {
        await Promise.all(urls.map(decodeImage));
      } catch {
        if (cancelled) return;
        // One brief retry before reporting load failure
        await new Promise((r) => setTimeout(r, 350));
        try {
          await Promise.all(urls.map(decodeImage));
        } catch {
          if (!cancelled) {
            setAssetsError('Required challenge flag could not load. Check connection.');
          }
          return;
        }
      }
      if (cancelled || readySentRoundRef.current === round.roundId) return;
      readySentRoundRef.current = round.roundId;
      void sendRoundReady(matchId, round.roundId);
    };

    void loadAll();
    return () => {
      cancelled = true;
    };
  }, [matchId, round, roundStarted, mapReadyOrFallback, sendRoundReady]);

  useEffect(() => {
    if (round?.roundId && roundStarted) {
      playCue('start');
      setRoundBannerVisible(true);
      const t = setTimeout(() => setRoundBannerVisible(false), 1200);
      return () => clearTimeout(t);
    }
  }, [round?.roundId, roundStarted]);

  useEffect(() => {
    if (result) playCue(result.isCorrect ? 'success' : 'miss');
  }, [result]);

  async function lock(answer: string) {
    if (!round || disabled) return;
    setSubmitting(true);
    playCue('lock');
    const res = await submitAnswer(matchId, round.roundId, answer);
    if (!res.ok) setSubmitError(res.error || 'Try again');
    else setSubmitError(null);
    setSubmitting(false);
  }

  useEffect(() => {
    if (round?.mode !== 'BORDER_BATTLE' || disabled) return;
    function key(e: KeyboardEvent) {
      if (
        round?.mode !== 'BORDER_BATTLE' ||
        e.repeat ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        document.querySelector('dialog[open]')
      )
        return;
      const option = round.choices[Number(e.key) - 1];
      if (option) {
        setSelectedChoiceId(option.choiceId);
        void lock(option.choiceId);
      }
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  const submittedFeedbackStyle =
    myFeedback?.isCorrect === true
      ? '!bg-emerald-950/90 !border-emerald-400 text-emerald-200'
      : myFeedback?.isCorrect === false
        ? '!bg-rose-950/90 !border-rose-400 text-rose-200'
        : '!bg-indigo-950/90 !border-blue-400 text-blue-200';

  return (
    <div className="arena space-y-3">
      <MatchHud
        match={snap}
        me={me}
        other={opponent}
        pendingLock={submitting}
        onLeave={() => setForfeitOpen(true)}
      />

      <ConfirmExitDialog
        open={forfeitOpen}
        title="Forfeit Match?"
        body="If you leave now, your opponent wins the match."
        confirmLabel="Yes, Forfeit"
        onCancel={() => setForfeitOpen(false)}
        onConfirm={async () => {
          const res = await leaveMatch(matchId);
          setForfeitOpen(false);
          if (!res.ok) setSubmitError(res.error || 'Try again');
        }}
      />

      {/* Round Result Reveal Card OR Active Prompt / Submission Status */}
      {lastCompleted ? (
        <RoundResultRevealPanel
          completed={lastCompleted}
          me={me}
          opponent={opponent}
          countryNames={countryNames}
          totalRounds={snap.totalRounds}
          clockOffsetMs={clockOffsetMs}
        />
      ) : (
        <div
          className={`feedback px-4 py-2.5 gap-3 ${mySubmitted ? submittedFeedbackStyle : ''}`}
          role="status"
          aria-live="polite"
        >
          {isPreparingRound ? (
            <span className="text-sky-200 font-bold">
              {assetsError || `Preparing Round ${snap.currentRoundNumber} — syncing map & flags…`}
            </span>
          ) : mySubmitted ? (
            <div className="flex flex-wrap items-center justify-center gap-2 text-sm sm:text-base font-extrabold">
              <Lock className="h-4 w-4 shrink-0" />
              {myFeedback?.isCorrect === true ? (
                <span>
                  ✓ Correct{selectedMapCountry ? ` (${selectedMapCountry.name})` : ''}! Waiting for{' '}
                  {opponent.username}…
                </span>
              ) : myFeedback?.isCorrect === false ? (
                <span>
                  ✗ Incorrect{selectedMapCountry ? ` (${selectedMapCountry.name})` : ''} — revealing answer once{' '}
                  {opponent.username} locks in…
                </span>
              ) : (
                <span>Answer locked — waiting for {opponent.username}…</span>
              )}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {roundBannerVisible && (
                <span className="rounded-full bg-amber-400 px-2.5 py-0.5 text-xs font-black uppercase text-slate-950">
                  Round {snap.currentRoundNumber} Start!
                </span>
              )}
              <span>
                {snap.submittedPlayerIds.length > 0
                  ? `${opponent.username} locked in! Check the clock and make your call!`
                  : round?.mode === 'BORDER_BATTLE'
                    ? 'Match the silhouette to its national flag · Tap a flag or press 1–4'
                    : round?.mode === 'FLAG_ROULETTE'
                      ? 'Identify the flag on the world map, then press Lock Answer'
                      : 'Guess letters (+10) or type the full country name (+50)'}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Challenge Stage Container (kept hidden during round:prepare so images & map pre-decode cleanly) */}
      <div className={isPreparingRound ? 'relative min-h-[260px]' : ''}>
        {isPreparingRound && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 rounded-2xl border border-[#2c386e] bg-[#11192B]/95 p-8 text-center">
            <Sparkles className="h-8 w-8 animate-spin text-sky-400" />
            <div className="text-lg font-bold text-white">
              Preparing Round {snap.currentRoundNumber}…
            </div>
            <p className="text-xs text-slate-300">
              {assetsError || 'Decoding challenge visuals so your timer starts fairly.'}
            </p>
          </div>
        )}
        <div className={isPreparingRound ? 'opacity-0 pointer-events-none select-none' : 'space-y-3'}>
          {/* Flag Roulette Stage */}
          {round?.mode === 'FLAG_ROULETTE' && (
            <>
              <div className="flag-row">
                <div className="flex items-center gap-3 min-w-0">
                  <GameImage
                    src={round.flagUrl}
                    alt="National flag challenge"
                    className="h-14 w-24 sm:h-16 sm:w-28 rounded-lg border border-[#3a4784] bg-[#0B111E] shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Selected Country
                    </div>
                    <strong className="block truncate text-base sm:text-lg text-white">
                      {selectedMapCountry?.name ||
                        resolveCountryLabel(snap.ownAnswer, countryNames) ||
                        'Tap a country on the map'}
                    </strong>
                  </div>
                </div>
                <button
                  type="button"
                  className="mini shrink-0"
                  disabled={disabled || !selectedMapCountry}
                  onClick={() => selectedMapCountry && void lock(selectedMapCountry.iso3)}
                >
                  <Lock size={17} />
                  {mySubmitted ? 'Locked' : 'Lock Answer'}
                </button>
              </div>
              <WorldMapPicker
                selectedIso3={selectedMapCountry?.iso3 || snap.ownAnswer || null}
                onSelectCountry={setSelectedMapCountry}
                disabled={disabled}
                revealCorrectIso3={lastCompleted?.correctCountry.iso3}
                revealCentroid={lastCompleted?.correctCountry.centroid}
                onReadyChange={setMapReadyOrFallback}
              />
            </>
          )}

          {/* Country Hangman Stage */}
          {round && round.mode === 'COUNTRY_HANGMAN' && (
            <div className="rounded-xl border border-[#25334F] bg-[#11192B] p-4 sm:p-6">
              <HangmanBoard
                key={round.roundId}
                board={round.board}
                disabled={disabled}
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

          {/* Border Battle Stage */}
          {round && round.mode === 'BORDER_BATTLE' && (
            <div className="borders grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              <div className="lg:col-span-7">
                <CountrySilhouette silhouette={round.silhouette} className="h-full" />
              </div>

              <div className="lg:col-span-5 rounded-xl border border-[#25334F] bg-[#11192B] p-4 sm:p-5 flex flex-col justify-between space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  {round.choices.map((choice, index) => {
                    const isSelected = (selectedChoiceId || snap.ownAnswer) === choice.choiceId;
                    const isRevealedCorrect = lastCompleted?.correctChoiceId === choice.choiceId;
                    const isRevealedWrong = Boolean(
                      lastCompleted && isSelected && lastCompleted.correctChoiceId !== choice.choiceId,
                    );
                    const isImmediateCorrect = Boolean(
                      !lastCompleted && isSelected && myFeedback?.isCorrect === true,
                    );
                    const isImmediateWrong = Boolean(
                      !lastCompleted && isSelected && myFeedback?.isCorrect === false,
                    );
                    const dimmedOther = Boolean(lastCompleted && !isRevealedCorrect && !isSelected);

                    return (
                      <button
                        key={choice.choiceId}
                        type="button"
                        disabled={disabled}
                        onClick={() => {
                          setSelectedChoiceId(choice.choiceId);
                          void lock(choice.choiceId);
                        }}
                        className={`group relative overflow-hidden rounded-xl border-2 p-2.5 transition-all ${
                          isRevealedCorrect || isImmediateCorrect
                            ? 'border-emerald-400 bg-emerald-500/20 ring-2 ring-emerald-400/50'
                            : isRevealedWrong || isImmediateWrong
                              ? 'border-rose-500 bg-rose-500/20 ring-2 ring-rose-500/50'
                              : isSelected
                                ? 'border-blue-400 bg-blue-500/20 ring-2 ring-blue-400/40'
                                : dimmedOther
                                  ? 'border-[#25334F] bg-[#0B111E] opacity-50'
                                  : 'border-[#2c386e] bg-[#0B111E] hover:border-amber-300 hover:bg-[#182238] hover:scale-[1.02]'
                        } disabled:cursor-not-allowed`}
                      >
                        <GameImage
                          src={choice.flagUrl}
                          alt={'Flag option ' + (index + 1)}
                          className="w-full aspect-[4/3] rounded-md bg-[#090e26]"
                        />
                        <span className="absolute bottom-1.5 right-1.5 rounded-md border border-[#475394] bg-[#0f1538]/95 px-2 py-0.5 text-xs font-mono font-black text-slate-200">
                          {index + 1}
                        </span>
                        {(isSelected || isRevealedCorrect) && (
                          <span
                            className={`absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded-md inline-flex items-center gap-1 text-[11px] font-bold shadow ${
                              isRevealedCorrect || isImmediateCorrect
                                ? 'bg-emerald-950/95 border border-emerald-400/60 text-emerald-300'
                                : isRevealedWrong || isImmediateWrong
                                  ? 'bg-rose-950/95 border border-rose-400/60 text-rose-300'
                                  : 'bg-indigo-950/95 border border-blue-400/60 text-blue-200'
                            }`}
                          >
                            <Lock className="h-3 w-3" />
                            {isRevealedCorrect || isImmediateCorrect
                              ? 'Correct!'
                              : isRevealedWrong || isImmediateWrong
                                ? 'Wrong'
                                : 'Locked'}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Persistent Previous-Round Mini Recap Pill during Active Play so fast players never miss what happened */}
      {previousCompleted && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#2d366b] bg-[#121741]/90 px-4 py-2 text-xs text-slate-300">
          <div className="flex items-center gap-2">
            <span className="font-mono text-slate-400">
              Previous (R{previousCompleted.roundNumber}):
            </span>
            <GameImage
              src={previousCompleted.correctCountry.flagUrl}
              alt={previousCompleted.correctCountry.name}
              className="h-4 w-6 rounded-sm"
            />
            <strong className="text-white">{previousCompleted.correctCountry.name}</strong>
          </div>
          <span
            className={
              previousCompleted.playerResults[me.id]?.isCorrect
                ? 'font-mono font-bold text-emerald-300'
                : 'font-mono font-bold text-rose-300'
            }
          >
            {previousCompleted.playerResults[me.id]?.isCorrect
              ? `+${previousCompleted.playerResults[me.id]?.pointsAwarded ?? 0} pts`
              : 'Missed (+0 pts)'}
          </span>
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
