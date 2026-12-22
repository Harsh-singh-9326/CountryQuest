'use client';
import { createContext, useContext, useEffect, useState } from 'react';
import { useAuth } from './AuthProvider';

const notes = {
  tap: [520],
  start: [392, 523, 784],
  success: [523, 659, 784],
  miss: [330, 220],
  win: [523, 659, 784, 1047],
  tick: [740],
};
let audio: AudioContext | undefined;
let audible = false;
export function playCue(cue: keyof typeof notes) {
  if (!audible || !audio || audio.state !== 'running') return;
  const ctx = audio;
  notes[cue].forEach((hz, i) => {
    const osc = ctx.createOscillator(),
      gain = ctx.createGain(),
      t = ctx.currentTime + i * 0.1;
    osc.type = 'triangle';
    osc.frequency.value = hz;
    gain.gain.setValueAtTime(0.09, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.19);
  });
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
    setPrefs({ ...prefs, [key]: !prefs[key] });
  }
  return <Preferences.Provider value={{ ...prefs, toggle }}>{children}</Preferences.Provider>;
}
