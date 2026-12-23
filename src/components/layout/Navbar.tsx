'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { Settings, Volume2, VolumeX, X, ChevronDown, House, BookOpen } from 'lucide-react';
import { useEffects } from '../providers/Effects';
import { useAuth } from '../providers/AuthProvider';
import { useSocket } from '../providers/SocketProvider';
import { QuickPlayCard } from '../auth/QuickPlayCard';
import { PixelIcon } from '../ui/PixelIcon';
import { isTerminalMatchState } from '@/shared/state-machine';
import { GAME_MODE_META } from '@/shared/constants';

export function Navbar() {
  const path = usePathname(),
    router = useRouter(),
    home = path === '/';
  const { user, settings, logout } = useAuth();
  const { activeMatch, queueStatus, leaveQueue } = useSocket();
  const { sound, motion, toggle } = useEffects();
  const [panel, setPanel] = useState<'Settings' | 'Player' | 'How to play' | 'QuickPlay' | null>(
    null,
  );
  const [confirmSwitch, setConfirmSwitch] = useState(false);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    setPanel(null);
    setConfirmSwitch(false);
  }, [path]);
  useEffect(() => {
    setConfirmSwitch(false);
    if (panel) ref.current?.showModal();
    else ref.current?.close();
  }, [panel]);
  const live = activeMatch && !isTerminalMatchState(activeMatch.state);
  const muted = !sound || settings?.soundEnabled === false;
  return (
    <>
      <header className="topbar">
        {!home && (
          <Link className="mini" href="/" aria-label="Main menu">
            <House size={21} />
            <span>Menu</span>
          </Link>
        )}
        <Link className="mini" href="/leaderboard" aria-label="Leaderboard">
          <PixelIcon name="trophy" />
          <span>Leaderboard</span>
        </Link>
        <div className="grow" />
        {!home && (
          <button className="mini" aria-label="How to play" onClick={() => setPanel('How to play')}>
            <BookOpen size={21} />
          </button>
        )}
        <button
          className="mini"
          aria-label={muted ? 'Enable sound' : 'Mute sound'}
          onClick={() =>
            settings?.soundEnabled === false ? setPanel('Settings') : toggle('sound')
          }
        >
          {muted ? <VolumeX /> : <Volume2 />}
        </button>
        <button className="mini" aria-label="Settings" onClick={() => setPanel('Settings')}>
          <Settings />
        </button>
        {user ? (
          <button className="mini" onClick={() => setPanel('Player')} aria-label="Player menu">
            <img src={user.avatarUrl} alt="" width="25" />
            <span className="truncate max-w-32">{user.username}</span>
            <ChevronDown size={16} />
          </button>
        ) : (
          <button
            type="button"
            className="mini login"
            onClick={() => setPanel('QuickPlay')}
            aria-label="Play as guest"
          >
            <PixelIcon name="person" />
            Quick Play
          </button>
        )}
      </header>
      {live && path !== '/match/' + activeMatch.matchId && (
        <Link className="return" href={'/match/' + activeMatch.matchId}>
          Return to match · Clock running
        </Link>
      )}
      {queueStatus.inQueue && path !== '/matchmaking' && (
        <button className="return" onClick={() => void leaveQueue()}>
          Searching for an opponent · Cancel search
        </button>
      )}
      <dialog
        className="pop"
        ref={ref}
        aria-label={panel || 'Menu'}
        onCancel={() => setPanel(null)}
        onClick={(e) => {
          if (e.target === ref.current) setPanel(null);
        }}
      >
        <section className="space-y-4 p-6">
          <div className="flex justify-between items-center">
            <h2>{panel === 'QuickPlay' ? 'Play as Guest' : panel}</h2>
            <button aria-label="Close" className="mini" onClick={() => setPanel(null)}>
              <X />
            </button>
          </div>
          {panel === 'QuickPlay' && !user && (
            <QuickPlayCard
              title="Enter Country Clash"
              subtitle="No signup required — choose a display name and flag."
              ctaLabel="Enter Arena"
              onSuccess={() => setPanel(null)}
            />
          )}
          {panel === 'Player' && user && (
            <>
              <div className="flex items-center gap-2">
                {user.flagUrl && (
                  <img
                    src={user.flagUrl}
                    alt={user.countryName ?? 'Flag'}
                    className="h-4 w-6 rounded-sm object-cover"
                  />
                )}
                <span>
                  {user.username} · {user.rating} Elo · {user.tier}
                </span>
              </div>
              <nav className="grid grid-cols-2 gap-3">
                {[
                  ['dashboard', 'Dashboard'],
                  ['profile', 'Profile'],
                  ['history', 'Ranked history'],
                  ['ai-history', 'AI history'],
                  ['emotes', 'Emote deck'],
                  ['settings', 'Settings & friends'],
                  ['play', 'Play online'],
                  ['play-ai', 'Play vs AI'],
                  ['daily', 'Daily challenge'],
                ].map(([href, label]) => (
                  <Link
                    key={href}
                    href={'/' + href}
                    className="mini"
                    onClick={() => setPanel(null)}
                  >
                    {label}
                  </Link>
                ))}
              </nav>
              {user.isGuest && confirmSwitch ? (
                <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 p-3 space-y-2 text-sm">
                  <p className="text-rose-200">
                    Switching players ends access to this guest profile. Continue?
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className="mini"
                      onClick={() => setConfirmSwitch(false)}
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      className="mini bg-rose-700"
                      onClick={async () => {
                        await logout();
                        setConfirmSwitch(false);
                        setPanel(null);
                        router.push('/');
                      }}
                    >
                      Yes, Switch
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  className="text-rose-300"
                  onClick={async () => {
                    if (user.isGuest) {
                      setConfirmSwitch(true);
                      return;
                    }
                    await logout();
                    setPanel(null);
                    router.push('/');
                  }}
                >
                  Switch player
                </button>
              )}
            </>
          )}
          {panel === 'Settings' && (
            <>
              <p>On this device</p>
              <label>
                <input type="checkbox" checked={sound} onChange={() => toggle('sound')} /> Sound
                effects
              </label>
              <label>
                <input type="checkbox" checked={motion} onChange={() => toggle('motion')} />{' '}
                Animations
              </label>
              {settings && (!settings.soundEnabled || !settings.animationsEnabled) && (
                <p>
                  Your profile also disables{' '}
                  {[!settings.soundEnabled && 'sound', !settings.animationsEnabled && 'animations']
                    .filter(Boolean)
                    .join(' and ')}
                  .
                </p>
              )}
              {user && (
                <Link className="mini" onClick={() => setPanel(null)} href="/settings">
                  Player settings & friends
                </Link>
              )}
            </>
          )}
          {panel === 'How to play' && (
            <>
              <p>
                Play five rounds in one mode. Each round lasts up to 20 seconds. Once either
                player locks an answer or solves the word, the other has at most 5 seconds left.
              </p>
              <p>
                <strong className="block text-amber-300">How to win</strong>
                Whoever gets more answers right wins. Both players can score in the same round. Ties
                go to the player with more points, then to the player who spent less total time
                on correct answers. If all three are tied, it’s a draw.
              </p>
              {Object.entries(GAME_MODE_META).map(([key, m]) => (
                <p key={key}>
                  <strong className="block text-amber-300">{m.label}</strong>
                  {m.rules}
                </p>
              ))}
              <p>
                Map and flag answers earn 100 points. In all modes, finish correctly first for 20
                extra points and earn up to 30 for speed.
              </p>
              <p>
                Daily challenges allow one submission per UTC day.
              </p>
            </>
          )}
          {live && (
            <p className="text-amber-300">The match clock keeps running while this menu is open.</p>
          )}
        </section>
      </dialog>
      {home && (
        <button className="help-link" onClick={() => setPanel('How to play')}>
          <BookOpen size={21} />
          How to Play
        </button>
      )}
    </>
  );
}
