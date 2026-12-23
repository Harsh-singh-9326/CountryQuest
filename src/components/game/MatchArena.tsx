'use client';
import Link from 'next/link';
import { useState, useEffect, useRef } from 'react';
import { Flag, Keyboard, Lock, Map as MapIcon, ShieldAlert, Sparkles } from 'lucide-react';
import type { ActiveMatchSnapshot, GameMode, PlayerRoundResult, PlayerSummary } from '@/shared/types';
import { GAME_MODES, GAME_MODE_META } from '@/shared/constants';
import { QuickPlayCard } from '../auth/QuickPlayCard';
import { useAuth } from '../providers/AuthProvider';
import { useSocket } from '../providers/SocketProvider';
import { playCue } from '../providers/Effects';
import { MatchHud } from './MatchHud';
import { MatchResultView } from './MatchResultView';
import { HangmanBoard } from './HangmanBoard';
import { CountrySilhouette } from './CountrySilhouette';
import { WorldMapPicker } from './LazyMap';

const MODE_ICONS: Record<GameMode, typeof Flag> = {
  FLAG_ROULETTE: Flag,
  COUNTRY_HANGMAN: Keyboard,
  BORDER_BATTLE: MapIcon,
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
          <button
            type="button"
            className="mini"
            disabled={busy}
            onClick={onCancel}
          >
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
  const [spinIdx, setSpinIdx] = useState(0);
  const [landed, setLanded] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState('');

  // Auto-ready immediately when arriving in the match (player already clicked Play/Start)
  useEffect(() => {
    if (connectionStatus === 'connected' && !me.ready) {
      void sendReady(match.matchId, true);
    }
  }, [connectionStatus, match.matchId, me.ready, sendReady]);

  // Mode roulette spin animation locking onto match.mode
  useEffect(() => {
    const targetIdx = Math.max(0, GAME_MODES.indexOf(match.mode));
    if (document.documentElement.classList.contains('still')) {
      setSpinIdx(targetIdx);
      setLanded(true);
      return;
    }

    let step = 0;
    const totalSteps = 12 + targetIdx;
    setLanded(false);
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
    }, 105);

    return () => clearInterval(timer);
  }, [match.matchId, match.mode]);

  useEffect(() => {
    if (match.mode === 'FLAG_ROULETTE') {
      void import('./WorldMapPicker');
      void fetch('/geo/countries.geojson', { cache: 'force-cache' }).catch(() => {});
    }
  }, [match.mode]);

  const highlightedMode = landed ? match.mode : GAME_MODES[spinIdx];
  const mode = GAME_MODE_META[match.mode];

  function badge(p: PlayerSummary) {
    return (
      <div className="min-w-0 space-y-1.5">
        <img src={p.avatarUrl} alt="" className="w-16 sm:w-20 mx-auto rounded-xl" />
        <div className="truncate text-lg font-extrabold">
          {p.flagUrl && (
            <img
              src={p.flagUrl}
              title={p.countryName}
              alt={p.countryName}
              width="23"
              className="inline mr-1"
            />
          )}
          {p.username}
        </div>
        <p className="capitalize text-xs sm:text-sm text-slate-300">
          {p.isAi ? p.aiDifficulty + ' AI' : p.rating + ' Elo · ' + p.tier}
        </p>
      </div>
    );
  }

  return (
    <section className="lobby mx-auto mt-6 sm:mt-10 w-[94%] max-w-2xl rounded-2xl bg-[#11192B] p-4 sm:p-8 space-y-5 text-center">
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
          {landed ? 'Mode Locked In!' : 'Spinning Challenge Mode...'}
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
                      : 'border-[#2d356b] bg-[#0e1233] opacity-55'
                }`}
              >
                <Icon className="h-6 w-6 text-white" />
                <span className="text-xs sm:text-sm font-extrabold text-white leading-tight">
                  {GAME_MODE_META[m].label}
                </span>
              </div>
            );
          })}
        </div>

        {landed && (
          <div className="pt-1">
            <h1 className="text-2xl sm:text-3xl font-bold text-white">{mode.label}</h1>
            <p className="text-xs sm:text-sm text-slate-300 mt-1">{mode.rules}</p>
          </div>
        )}
      </div>

      <p role="status" className="text-sm font-bold text-emerald-300">
        {match.countdownEndsAt ? 'Starting Round 1...' : 'Connecting players...'}
      </p>

      <button type="button" className="p-2 text-xs underline text-slate-400" onClick={() => setConfirmOpen(true)}>
        Cancel & Leave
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
  if (!user)
    return (
      <div className="mx-auto max-w-xl px-4 py-12">
        <QuickPlayCard
          title="Enter Your Name to Join Match"
          subtitle="No signup required."
          ctaLabel="Join Match"
        />
      </div>
    );
  if (!match || match.state === 'CANCELLED')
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
  if (match.finalResult) return <MatchResultView result={match.finalResult} />;
  const me = match.players.find((p) => p.id === user.id);
  const other = me ? match.players.find((p) => p.id !== me.id) : undefined;
  if (!me || !other)
    return (
      <div className="text-center py-12 space-y-4">
        <p>You are not a participant in this match.</p>
        <Link href="/play" className="mini mx-auto w-fit">
          Back to play
        </Link>
      </div>
    );
  if (['MATCHED', 'READY', 'COUNTDOWN'].includes(match.state))
    return <ModeSpinIntro match={match} me={me} other={other} />;
  return <Battle key={matchId} snap={match} me={me} opponent={other} />;
}

function roundFeedback(result: PlayerRoundResult, mode: GameMode) {
  const points = `+${result.pointsAwarded} pts`;
  if (result.isCorrect) return `✓ +1 (${points})`;
  if (mode === 'COUNTRY_HANGMAN') return `✗ Unsolved (${points})`;
  return result.submitted ? '✗ Wrong' : '✗ Time up';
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
  const {
    submitAnswer,
    guessHangmanLetter,
    solveHangmanName,
    leaveMatch,
    connectionStatus,
    lastAnswerFeedback,
  } = useSocket();
  const [selectedMapCountry, setSelectedMapCountry] = useState<{
    iso3: string;
    name: string;
  } | null>(null);
  const [selectedChoiceId, setSelectedChoiceId] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [forfeitOpen, setForfeitOpen] = useState(false);
  const { matchId, round } = snap;
  const lastCompleted = snap.state === 'ROUND_COMPLETED' ? snap.completedRounds.at(-1) : undefined;
  const result = lastCompleted?.playerResults[me.id];
  const oppResult = lastCompleted?.playerResults[opponent.id];
  const myFeedback =
    round && lastAnswerFeedback?.roundId === round.roundId ? lastAnswerFeedback : null;
  const mySubmitted = snap.submittedPlayerIds.includes(me.id);
  const disabled =
    mySubmitted || submitting || snap.state !== 'ACTIVE' || connectionStatus !== 'connected';
  useEffect(() => {
    setSelectedMapCountry(null);
    setSelectedChoiceId(null);
    setSubmitError(null);
    setSubmitting(false);
    if (round?.roundId) playCue('start');
  }, [round?.roundId]);
  useEffect(() => {
    if (result) playCue(result.isCorrect ? 'success' : 'miss');
  }, [result]);
  async function lock(answer: string) {
    if (!round || disabled) return;
    setSubmitting(true);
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
  return (
    <div className="arena">
      <MatchHud
        match={snap}
        me={me}
        other={opponent}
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
      <div
        className={`feedback px-4 py-2.5 gap-3 ${
          lastCompleted
            ? lastCompleted.roundWinnerId === me.id
              ? '!bg-emerald-950/90 !border-emerald-400'
              : lastCompleted.roundWinnerId === opponent.id
                ? '!bg-rose-950/90 !border-rose-400'
                : '!bg-amber-950/80 !border-amber-400'
            : mySubmitted && myFeedback?.isCorrect === true
              ? '!bg-emerald-950/80 !border-emerald-400'
              : mySubmitted && myFeedback?.isCorrect === false
                ? '!bg-rose-950/80 !border-rose-400'
                : ''
        }`}
        role="status"
      >
        {lastCompleted && result && oppResult ? (
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
            <span
              className={`rounded-full px-3 py-0.5 text-xs sm:text-sm font-black uppercase tracking-wide ${
                lastCompleted.roundWinnerId === me.id
                  ? 'bg-emerald-400 text-slate-950'
                  : lastCompleted.roundWinnerId === opponent.id
                    ? 'bg-rose-500 text-white'
                    : 'bg-amber-400 text-slate-950'
              }`}
            >
              {lastCompleted.roundWinnerId === me.id
                ? `You Won Round ${lastCompleted.roundNumber}!`
                : lastCompleted.roundWinnerId === opponent.id
                  ? `${opponent.username} Won Round ${lastCompleted.roundNumber}`
                  : `Round ${lastCompleted.roundNumber} Draw`}
            </span>
            <span className="inline-flex items-center gap-2 font-bold text-white">
              <img src={lastCompleted.correctCountry.flagUrl} width="32" alt="" className="rounded" />
              {lastCompleted.correctCountry.name}
            </span>
            <span className={result.isCorrect ? 'text-emerald-300 font-bold' : 'text-rose-300 font-bold'}>
              You · {roundFeedback(result, snap.mode)}
            </span>
            <span className={oppResult.isCorrect ? 'text-sky-300 font-semibold' : 'text-slate-400'}>
              {opponent.username} · {roundFeedback(oppResult, snap.mode)}
            </span>
          </div>
        ) : mySubmitted ? (
          myFeedback?.isCorrect === true ? (
            <span className="font-extrabold text-emerald-300">
              ✓ Correct! Locked in — waiting for {opponent.username}...
            </span>
          ) : myFeedback?.isCorrect === false ? (
            <span className="font-extrabold text-rose-300">
              ✗ Incorrect answer — waiting for {opponent.username}...
            </span>
          ) : (
            'Answer locked · Advancing...'
          )
        ) : snap.submittedPlayerIds.length > 0 ? (
          `${opponent.username} locked in! Check the clock!`
        ) : round?.mode === 'BORDER_BATTLE' ? (
          'Pick the matching flag · Tap or press 1–4'
        ) : round?.mode === 'FLAG_ROULETTE' ? (
          'Find the country and lock your answer'
        ) : (
          'Reveal letters or solve the country name'
        )}
      </div>
      {round?.mode === 'FLAG_ROULETTE' && (
        <>
          <div className="flag-row">
            <img src={round.flagUrl} alt="National flag challenge" />
            <strong>{selectedMapCountry?.name || snap.ownAnswer || 'Select a country'}</strong>
            <button
              className="mini"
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
          />
        </>
      )}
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
                return (
                  <button
                    key={choice.choiceId}
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      setSelectedChoiceId(choice.choiceId);
                      void lock(choice.choiceId);
                    }}
                    className={`group relative overflow-hidden rounded-xl border p-2.5 transition-all ${
                      isRevealedCorrect || isImmediateCorrect
                        ? 'border-emerald-500 bg-emerald-500/20 ring-2 ring-emerald-500/50'
                        : isRevealedWrong || isImmediateWrong
                          ? 'border-rose-500 bg-rose-500/20 ring-2 ring-rose-500/50'
                          : isSelected
                            ? 'border-blue-500 bg-blue-500/15 ring-2 ring-blue-500/40'
                            : 'border-[#25334F] bg-[#0B111E] hover:border-blue-400 hover:bg-[#182238]'
                    } disabled:cursor-not-allowed`}
                  >
                    <img
                      src={choice.flagUrl}
                      alt={'Flag option ' + (index + 1)}
                      className="w-full aspect-[4/3] rounded object-cover"
                    />
                    <span className="absolute left-1 top-1 rounded bg-indigo-950 px-2">
                      {index + 1}
                    </span>
                    {isSelected && (
                      <span
                        className={`absolute bottom-1 left-1 p-1 rounded inline-flex items-center gap-1 text-[11px] font-semibold ${
                          isRevealedCorrect || isImmediateCorrect
                            ? 'bg-emerald-950 text-emerald-300'
                            : isRevealedWrong || isImmediateWrong
                              ? 'bg-rose-950 text-rose-300'
                              : 'bg-indigo-950 text-blue-300'
                        }`}
                      >
                        <Lock className="h-3 w-3" />{' '}
                        {isRevealedCorrect || isImmediateCorrect
                          ? 'Correct!'
                          : isRevealedWrong || isImmediateWrong
                            ? 'Wrong'
                            : 'Selected'}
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
