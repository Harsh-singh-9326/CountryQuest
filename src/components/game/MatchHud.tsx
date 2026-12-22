'use client';
import { useState, useEffect } from 'react';
import { Lock, Smile } from 'lucide-react';
import type { ActiveMatchSnapshot, PlayerSummary } from '@/shared/types';
import { GAME_MODE_META } from '@/shared/constants';
import { getEmoteById } from '@/shared/emotes';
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
  }, [live]);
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
  const [open, setOpen] = useState(false),
    [cool, setCool] = useState(0);
  useEffect(() => {
    if (!cool) return;
    const timer = setTimeout(() => setCool(cool - 1), 1000);
    return () => clearTimeout(timer);
  }, [cool]);
  return (
    <div className="relative">
      <button
        className="flex items-center gap-1"
        aria-expanded={open}
        aria-label="Open emote picker"
        onClick={() => setOpen(!open)}
      >
        <Smile />
        {cool || 'Emotes'}
      </button>
      {open && (
        <div className="reactions">
          <div className="grid grid-cols-4 gap-2">
            {equippedEmotes.map((id) => (
              <button
                key={id}
                title={getEmoteById(id)?.name}
                disabled={cool > 0}
                onClick={async () => {
                  setOpen(false);
                  const res = await sendEmote(matchId, id);
                  setCool(res.ok ? 3 : Math.ceil((res.retryAfterMs || 0) / 1000));
                }}
              >
                <GlobiEmote emoteId={id} size={52} />
              </button>
            ))}
          </div>
          <button onClick={() => setMuteEmotes(!muteEmotes)}>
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
  function score(p: PlayerSummary) {
    const emote = activeEmotesByPlayer[p.id];
    return (
      <div className="player">
        <div className="portrait">
          {emote ? (
            <GlobiEmote emoteId={emote.emoteId} size={52} />
          ) : (
            <img src={p.avatarUrl} alt="" />
          )}
        </div>
        <div className="min-w-0">
          <div className="truncate">
            {p.flagUrl && <img className="inline w-5 mr-1" src={p.flagUrl} alt={p.countryName} />}
            {p.isAi && 'AI · '}
            {p.username}
          </div>
          <b key={match.scores[p.id]}>{match.scores[p.id]}</b>
          {match.submittedPlayerIds.includes(p.id) && (
            <Lock className="inline ml-2 text-emerald-300" size={16} aria-label="Locked" />
          )}
        </div>
      </div>
    );
  }
  return (
    <section className="hud">
      <div className="toolbar">
        <Emotes matchId={match.matchId} />
        <strong>{GAME_MODE_META[match.mode].label}</strong>
        <button onClick={onLeave}>Forfeit</button>
      </div>
      <div className="scores">
        {score(me)}
        <Clock match={match} />
        {score(other)}
      </div>
      {match.opponentDisconnected && (
        <p className="text-center text-amber-200">
          Opponent disconnected · 15s to reconnect · Clock continues
        </p>
      )}
    </section>
  );
}
