'use client';
import Link from 'next/link';
import { useState, useEffect } from 'react';
import { Lock, ShieldAlert } from 'lucide-react';
import type { ActiveMatchSnapshot, PlayerSummary } from '@/shared/types';
import { GAME_MODE_META } from '@/shared/constants';
import { QuickPlayCard } from '../auth/QuickPlayCard';
import { useAuth } from '../providers/AuthProvider';
import { useSocket } from '../providers/SocketProvider';
import { playCue } from '../providers/Effects';
import { MatchHud } from './MatchHud';
import { MatchResultView } from './MatchResultView';
import { HangmanBoard } from './HangmanBoard';
import { CountrySilhouette } from './CountrySilhouette';
import { WorldMapPicker } from './LazyMap';

function Lobby({
  match,
  me,
  other,
}: {
  match: ActiveMatchSnapshot;
  me: PlayerSummary;
  other: PlayerSummary;
}) {
  const { leaveMatch, sendReady, connectionStatus } = useSocket();
  const [now, setNow] = useState(Date.now),
    [error, setError] = useState('');
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(timer);
  }, []);
  const seconds = Math.max(
    0,
    Math.ceil(((match.countdownEndsAt || match.readyDeadlineAt || now) - now) / 1000),
  );
  useEffect(() => {
    if (match.mode === 'FLAG_ROULETTE') {
      void import('./WorldMapPicker');
      void fetch('/geo/countries.geojson', { cache: 'force-cache' }).catch(() => {});
    }
  }, [match.mode]);
  const mode = GAME_MODE_META[match.mode];
  function badge(p: PlayerSummary) {
    return (
      <div className="min-w-0 space-y-2">
        <img src={p.avatarUrl} alt="" className="w-16 sm:w-24 mx-auto rounded-xl" />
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
        <p className="capitalize text-sm text-slate-300">
          {p.isAi ? p.aiDifficulty + ' AI' : p.rating + ' Elo · ' + p.tier}
        </p>
        <strong className={p.ready ? 'text-emerald-300' : 'text-amber-300'}>
          {!p.connected ? 'Offline' : p.ready ? 'Ready' : 'Waiting'}
        </strong>
      </div>
    );
  }
  return (
    <section className="lobby mx-auto mt-6 sm:mt-12 w-[94%] max-w-2xl rounded-2xl bg-[#11192B] p-4 sm:p-8 space-y-5 text-center">
      <p className="text-amber-300">
        {match.isAiMatch ? 'AI practice' : 'Ranked duel'} · 5 rounds · 20s
      </p>
      <h1>{mode.label}</h1>
      <p>{mode.rules}</p>
      <div className="versus">
        {badge(me)}
        <b>{match.countdownEndsAt ? seconds : 'VS'}</b>
        {badge(other)}
      </div>
      {match.countdownEndsAt ? (
        <p role="status">Get ready…</p>
      ) : (
        <>
          <button
            className="arcade swords w-64 max-w-full mx-auto"
            disabled={connectionStatus !== 'connected'}
            onClick={async () => {
              const res = await sendReady(match.matchId, !me.ready);
              if (!res.ok) setError(res.error || 'Try again');
            }}
          >
            {me.ready ? 'Cancel Ready' : 'Ready Up'} · {seconds}
          </button>
          <button
            className="p-2 underline"
            onClick={async () => {
              if (confirm('Leave this lobby?')) {
                const res = await leaveMatch(match.matchId);
                if (!res.ok) setError(res.error || 'Try again');
              }
            }}
          >
            Leave lobby
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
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
    return <Lobby match={match} me={me} other={other} />;
  return <Battle key={matchId} snap={match} me={me} opponent={other} />;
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
  const { submitAnswer, guessHangmanLetter, solveHangmanName, leaveMatch, connectionStatus } =
    useSocket();
  const [selectedMapCountry, setSelectedMapCountry] = useState<{
    iso3: string;
    name: string;
  } | null>(null);
  const [selectedChoiceId, setSelectedChoiceId] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const { matchId, round } = snap;
  const lastCompleted = snap.state === 'ROUND_COMPLETED' ? snap.completedRounds.at(-1) : undefined;
  const result = lastCompleted?.playerResults[me.id];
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
        onLeave={async () => {
          if (confirm('Forfeit this match? This counts as a loss.')) {
            const res = await leaveMatch(matchId);
            if (!res.ok) setSubmitError(res.error || 'Try again');
          }
        }}
      />
      <div className="feedback" role="status">
        {lastCompleted && result ? (
          <>
            <img src={lastCompleted.correctCountry.flagUrl} width="34" alt="" />
            <strong>{lastCompleted.correctCountry.name}</strong>
            <span className={result.isCorrect ? 'text-emerald-300' : 'text-rose-300'}>
              {result.isCorrect ? 'Correct' : result.submitted ? 'Missed' : 'Time up'} +
              {result.pointsAwarded}
            </span>
            <span>Rival +{lastCompleted.playerResults[opponent.id].pointsAwarded}</span>
          </>
        ) : mySubmitted ? (
          'Answer locked · Waiting for opponent'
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
                      isRevealedCorrect
                        ? 'border-emerald-500 bg-emerald-500/20 ring-2 ring-emerald-500/50'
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
                      <span className="absolute bottom-1 left-1 bg-indigo-950 p-1 rounded inline-flex items-center gap-1 text-[11px] font-semibold text-blue-300">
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
