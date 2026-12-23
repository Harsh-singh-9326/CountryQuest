'use client';
import { createContext, useContext, useEffect, useState } from 'react';
import { useAuth } from './AuthProvider';

interface ToneSpec {
  hz: number;
  type?: OscillatorType;
  vol?: number;
  dur?: number;
  gap?: number;
}

const CUES = {
  tap: [{ hz: 540, type: 'triangle', vol: 0.06, dur: 0.07 }],
  lock: [
    { hz: 440, type: 'triangle', vol: 0.08, dur: 0.08, gap: 0.05 },
    { hz: 660, type: 'sine', vol: 0.08, dur: 0.12 },
  ],
  start: [
    { hz: 392, type: 'triangle', vol: 0.08, dur: 0.12, gap: 0.08 },
    { hz: 523.25, type: 'triangle', vol: 0.08, dur: 0.12, gap: 0.08 },
    { hz: 783.99, type: 'sine', vol: 0.09, dur: 0.2 },
  ],
  correctKey: [
    { hz: 587.33, type: 'sine', vol: 0.08, dur: 0.09, gap: 0.05 },
    { hz: 880, type: 'sine', vol: 0.08, dur: 0.14 },
  ],
  wrongKey: [{ hz: 220, type: 'triangle', vol: 0.06, dur: 0.11 }],
  success: [
    { hz: 523.25, type: 'triangle', vol: 0.09, dur: 0.12, gap: 0.08 },
    { hz: 659.25, type: 'triangle', vol: 0.09, dur: 0.12, gap: 0.08 },
    { hz: 783.99, type: 'sine', vol: 0.1, dur: 0.18, gap: 0.08 },
    { hz: 1046.5, type: 'sine', vol: 0.09, dur: 0.24 },
  ],
  miss: [
    { hz: 329.63, type: 'triangle', vol: 0.07, dur: 0.14, gap: 0.1 },
    { hz: 246.94, type: 'triangle', vol: 0.07, dur: 0.22 },
  ],
  win: [
    { hz: 523.25, type: 'triangle', vol: 0.09, dur: 0.11, gap: 0.08 },
    { hz: 659.25, type: 'triangle', vol: 0.09, dur: 0.11, gap: 0.08 },
    { hz: 783.99, type: 'triangle', vol: 0.09, dur: 0.11, gap: 0.08 },
    { hz: 1046.5, type: 'sine', vol: 0.11, dur: 0.28, gap: 0.12 },
    { hz: 1318.5, type: 'sine', vol: 0.09, dur: 0.34 },
  ],
  tick: [{ hz: 760, type: 'sine', vol: 0.045, dur: 0.05 }],
} satisfies Record<string, ToneSpec[]>;

export type SoundCue = keyof typeof CUES;

let audio: AudioContext | undefined;
let audible = false;

export function playCue(cue: SoundCue) {
  if (!audible || !audio || audio.state !== 'running') return;
  const ctx = audio;
  let offset = 0;
  const steps: ToneSpec[] = CUES[cue];
  for (const step of steps) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t = ctx.currentTime + offset;
    const dur = step.dur ?? 0.14;
    osc.type = step.type ?? 'triangle';
    osc.frequency.setValueAtTime(step.hz, t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(step.vol ?? 0.08, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
    offset += step.gap ?? 0.09;
  }
}

const Preferences = createContext({
  sound: true,
  motion: true,
  toggle: (_key: 'sound' | 'motion') => {},
});

export const useEffects = () => useContext(Preferences);

export function Effects({ children }: { children: React.ReactNode }) {
  const { settings } = useAuth();
  const [prefs, setPrefs] = useState({ sound: true, motion: true });

  useEffect(() => {
    try {
      setPrefs({
        sound: localStorage.getItem('cc-sound') !== 'off',
        motion: localStorage.getItem('cc-motion') !== 'off',
      });
    } catch {}
  }, []);

  const sound = prefs.sound && settings?.soundEnabled !== false;
  const motion = prefs.motion && settings?.animationsEnabled !== false;

  useEffect(() => {
    document.documentElement.classList.toggle('still', !motion);
    audible = sound;
    function click(e: MouseEvent) {
      if (
        !sound ||
        typeof window === 'undefined' ||
        !window.AudioContext ||
        !(e.target instanceof Element) ||
        !e.target.closest('button,a')
      )
        return;
      audio ??= new AudioContext();
      if (audio.state === 'suspended') void audio.resume();
      playCue('tap');
    }
    document.addEventListener('click', click);
    return () => document.removeEventListener('click', click);
  }, [sound, motion]);

  function toggle(key: 'sound' | 'motion') {
    try {
      localStorage.setItem('cc-' + key, prefs[key] ? 'off' : 'on');
    } catch {}
    setPrefs((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  return <Preferences.Provider value={{ ...prefs, toggle }}>{children}</Preferences.Provider>;
}
