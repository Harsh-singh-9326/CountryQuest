'use client';
import { useState, useEffect } from 'react';
import { Lock, Smile } from 'lucide-react';
import type { ActiveMatchSnapshot, PlayerSummary } from '@/shared/types';
import { GAME_MODE_META } from '@/shared/constants';
import {
  EMOTE_CATALOG,
  NEW_EMOTE_IDS,
  getEmoteById,
  getUnlockedLaunchEmotes,
} from '@/shared/emotes';
import { GlobiEmote } from '../emotes/GlobiEmote';
import { useSocket } from '../providers/SocketProvider';
import { playCue } from '../providers/Effects';

function Clock({ match }: { match: ActiveMatchSnapshot }) {
  const [now, setNow] = useState(Date.now);
  const round = match.round;
  const live = match.state === 'ACTIVE';
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(timer);
  }, [live, round?.roundId]);
  const ms = live && round ? Math.max(0, round.endsAt - now) : 0;
  const seconds = Math.ceil(ms / 1000);
  useEffect(() => {
    if (seconds > 0 && seconds <= 3) playCue('tick');
  }, [seconds]);
  return (
    <div className="clock" style={{ color: live && seconds <= 5 ? '#ff859d' : '#ffdb59' }}>
      <span>
        Round {match.currentRoundNumber} / {match.totalRounds}
      </span>
      <b>
        {live
          ? (ms / 1000).toFixed(1) + 's'
          : (match.currentRoundNumber === match.totalRounds ? 'End' : 'Next') +
            ' ' +
            Math.max(
              0,
              Math.ceil(((match.completedRounds.at(-1)?.nextRoundStartsAt || now) - now) / 1000),
            )}
      </b>
      <div>
        <div style={{ width: Math.min(100, (ms / (round?.durationMs || 1)) * 100) + '%' }} />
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
      <div className="hidden sm:flex items-center gap-1">
        {equippedEmotes.slice(0, 6).map((id, idx) => (
          <button
            key={id}
            type="button"
            title={getEmoteById(id)?.name}
            disabled={cool > 0}
            onClick={() => void fire(id)}
            className={`${idx >= 4 ? 'hidden md:inline-flex' : 'inline-flex'} rounded-lg border border-[#41467e] bg-[#121742] p-0.5 hover:border-amber-300 transition-transform active:scale-95`}
          >
            <GlobiEmote emoteId={id} size={28} animate={false} />
          </button>
        ))}
      </div>
      <button
        type="button"
        className="flex items-center gap-1 rounded-lg bg-[#272f75] px-2.5 py-1 font-bold text-amber-300 hover:bg-[#343e96]"
        aria-expanded={open}
        aria-label="Open emote picker"
        onClick={() => setOpen(!open)}
      >
        <Smile size={18} />
        {cool ? `${cool}s` : 'Emotes'}
      </button>
      {open && (
        <div className="reactions space-y-2">
          <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => setShowAll(false)}
                className={`rounded px-2 py-1 min-h-0 ${
                  !showAll ? 'bg-amber-400 text-slate-950' : 'bg-[#121742] text-slate-300'
                }`}
              >
                My Deck (8)
              </button>
              <button
                type="button"
                onClick={() => setShowAll(true)}
                className={`rounded px-2 py-1 min-h-0 ${
                  showAll ? 'bg-amber-400 text-slate-950' : 'bg-[#121742] text-slate-300'
                }`}
              >
                All {allUnlocked.length} + New
              </button>
            </div>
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
                  <GlobiEmote emoteId={id} size={52} />
                  <span className="mt-0.5 max-w-full truncate text-[9px] font-semibold text-slate-200">
                    {def?.name ?? id}
                  </span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            className="w-full rounded bg-[#121742] py-1 text-xs text-slate-300"
            onClick={() => setMuteEmotes(!muteEmotes)}
          >
            {muteEmotes ? 'Unmute' : 'Mute'} opponent emotes
          </button>
        </div>
      )}
    </div>
  );
}

export function MatchHud({
  match,
  me,
  other,
  onLeave,
}: {
  match: ActiveMatchSnapshot;
  me: PlayerSummary;
  other: PlayerSummary;
  onLeave: () => void;
}) {
  const { activeEmotesByPlayer } = useSocket();
  const getRoundPoints = (playerId: string) =>
    match.completedRounds.filter((r) => r.playerResults[playerId]?.isCorrect).length;

  function score(p: PlayerSummary, alignRight: boolean) {
    const emote = activeEmotesByPlayer[p.id];
    const emoteDef = emote ? getEmoteById(emote.emoteId) : null;
    const roundPts = getRoundPoints(p.id);
    const battlePts = match.scores[p.id] ?? 0;
    return (
      <div className="player relative">
        <div className="portrait">
          <img src={p.avatarUrl} alt="" />
        </div>
        <div className="min-w-0">
          <div className="truncate">
            {p.flagUrl && <img className="inline w-5 mr-1" src={p.flagUrl} alt={p.countryName} />}
            {p.isAi && 'AI · '}
            {p.username}
          </div>
          <div className={`flex items-baseline gap-1.5 ${alignRight ? 'justify-end' : ''}`}>
            <b key={`rp-${roundPts}`} aria-label={`${p.username} round points`}>
              {roundPts}
            </b>
            <span className="text-[11px] font-bold text-slate-300">/ {match.totalRounds}</span>
            {match.submittedPlayerIds.includes(p.id) && (
              <Lock className="inline text-emerald-300" size={15} aria-label="Locked" />
            )}
          </div>
          <div className="text-[11px] font-mono font-bold text-sky-300/90" title="Tiebreak speed score">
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
        <strong>{GAME_MODE_META[match.mode].label}</strong>
        <button type="button" onClick={onLeave} className="text-rose-300 font-bold hover:text-rose-200">
          Forfeit
        </button>
      </div>
      <div className="scores">
        {score(me, false)}
        <div className="flex flex-col items-center gap-1.5">
          <Clock match={match} />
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
                  ? 'border-amber-300 bg-amber-400 text-slate-950 font-black scale-110'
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
          Opponent disconnected · 15s to reconnect · Clock continues
        </p>
      )}
    </section>
  );
}
