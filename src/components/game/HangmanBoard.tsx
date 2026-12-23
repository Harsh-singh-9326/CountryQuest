'use client';

import { CheckCircle2, Lock, Send, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { HangmanBoardState } from '../../shared/types';
import { playCue } from '../providers/Effects';

const KEYBOARD_ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M'],
];

interface HangmanBoardProps {
  board: HangmanBoardState;
  disabled?: boolean;
  onGuessLetter: (letter: string) => Promise<void>;
  onSolveName: (guess: string) => Promise<{ correct?: boolean; error?: string }>;
}

/**
 * Original interactive Globi Atlas Expedition visual tracker reacting to
 * hits (gold star beacons) and misses (wind gusts & compass tilt).
 */
function ExpeditionVisual({
  correctCount,
  missCount,
  pointsEarned,
  remainingCount,
  completed,
}: {
  correctCount: number;
  missCount: number;
  pointsEarned: number;
  remainingCount: number;
  completed: boolean;
}) {
  const maxTurbulence = 6;
  const clampedMiss = Math.min(maxTurbulence, missCount);
  const tiltDeg = completed ? 0 : clampedMiss * 4 - (correctCount > 0 ? 2 : 0);
  const liftY = completed ? -4 : Math.min(6, clampedMiss * 1.1);

  return (
    <div className="flex items-center gap-3 rounded-xl border border-[#2c386e] bg-[#0e1438] px-3.5 py-2.5">
      <svg
        viewBox="0 0 96 68"
        className="h-14 w-20 shrink-0"
        role="img"
        aria-label={`Expedition progress: ${correctCount} correct letters, ${missCount} missed letters`}
      >
        <defs>
          <radialGradient id="hgGlobe" cx="38%" cy="32%" r="65%">
            <stop offset="0%" stopColor="#60A5FA" />
            <stop offset="100%" stopColor="#1D4ED8" />
          </radialGradient>
        </defs>
        {/* Horizon Grid */}
        <path d="M6 56 H90" stroke="#334155" strokeWidth="1.5" strokeDasharray="3 3" />
        {/* Balloon / Globi Explorer */}
        <g transform={`translate(0 ${liftY}) rotate(${tiltDeg} 48 34)`}>
          {/* Balloon Envelope */}
          <path
            d="M32 22 C32 9, 64 9, 64 22 C64 30, 56 35, 53 38 H43 C40 35, 32 30, 32 22 Z"
            fill={completed ? '#10B981' : clampedMiss >= 5 ? '#F43F5E' : '#F59E0B'}
            stroke="#0F172A"
            strokeWidth="2"
          />
          <path d="M48 10 V38" stroke="#FEF3C7" strokeOpacity="0.65" strokeWidth="1.5" />
          {/* Ropes */}
          <line x1="43" y1="38" x2="44" y2="44" stroke="#CBD5E1" strokeWidth="1.2" />
          <line x1="53" y1="38" x2="52" y2="44" stroke="#CBD5E1" strokeWidth="1.2" />
          {/* Mini Globi */}
          <circle cx="48" cy="49" r="7.5" fill="url(#hgGlobe)" stroke="#0F172A" strokeWidth="1.8" />
          <path d="M43 47 C45 45, 48 47, 46 50 C45 52, 43 51, 43 47 Z" fill="#22C55E" />
          <circle cx="46" cy="48.5" r="1.2" fill="#FFF" />
          <circle cx="50.5" cy="48.5" r="1.2" fill="#FFF" />
        </g>
        {/* Hit Beacons Left/Right */}
        {correctCount > 0 && <circle cx="14" cy="18" r="2.5" fill="#FACC15" />}
        {correctCount >= 3 && <circle cx="82" cy="16" r="3" fill="#34D399" />}
        {clampedMiss >= 3 && (
          <path d="M12 34 H22 M74 28 H84" stroke="#FB7185" strokeWidth="2" strokeLinecap="round" />
        )}
      </svg>

      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold text-slate-200 flex items-center gap-1.5">
            {completed ? (
              <>
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                <span className="text-emerald-300">Word Solved &amp; Locked!</span>
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                <span>Tap letters (+10) or type full country (+50)</span>
              </>
            )}
          </span>
          <span className="rounded-md bg-[#18224a] border border-[#3a4784] px-2 py-0.5 font-mono font-bold text-sky-300">
            +{pointsEarned} pts
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs font-mono">
          <span className="text-emerald-300">Hits: {correctCount}</span>
          <span className="text-rose-300">Misses: {missCount}</span>
          <span className="text-slate-400">
            Remaining letters: {remainingCount}
          </span>
        </div>
      </div>
    </div>
  );
}

export function HangmanBoard({
  board,
  disabled = false,
  onGuessLetter,
  onSolveName,
}: HangmanBoardProps) {
  const [solveInput, setSolveInput] = useState('');
  const [solveStatus, setSolveStatus] = useState<string | null>(null);
  const [solveTone, setSolveTone] = useState<'error' | 'info'>('error');
  const [busy, setBusy] = useState(false);
  const [flashLetter, setFlashLetter] = useState<{ letter: string; correct: boolean } | null>(null);
  const prevCountsRef = useRef({
    correct: board.correctLetters.length,
    incorrect: board.incorrectLetters.length,
  });

  const locked = disabled || board.completed;

  useEffect(() => {
    const prev = prevCountsRef.current;
    if (board.correctLetters.length > prev.correct) {
      const latest = board.correctLetters[board.correctLetters.length - 1];
      setFlashLetter({ letter: latest, correct: true });
      playCue('correctKey');
    } else if (board.incorrectLetters.length > prev.incorrect) {
      const latest = board.incorrectLetters[board.incorrectLetters.length - 1];
      setFlashLetter({ letter: latest, correct: false });
      playCue('wrongKey');
    }
    prevCountsRef.current = {
      correct: board.correctLetters.length,
      incorrect: board.incorrectLetters.length,
    };
  }, [board.correctLetters, board.incorrectLetters]);

  useEffect(() => {
    if (!flashLetter) return;
    const t = setTimeout(() => setFlashLetter(null), 550);
    return () => clearTimeout(t);
  }, [flashLetter]);

  const handleLetter = async (letter: string) => {
    if (locked || busy || board.guessedLetters.includes(letter)) return;
    setBusy(true);
    setSolveStatus(null);
    try {
      await onGuessLetter(letter);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (locked || e.repeat || document.querySelector('dialog[open]')) return;
      const activeTag = document.activeElement?.tagName?.toLowerCase();
      if (activeTag === 'input' || activeTag === 'textarea') return;
      if (/^[a-zA-Z]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        void handleLetter(e.key.toUpperCase());
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const handleSolveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (locked || busy || solveInput.trim().length < 2) return;
    setBusy(true);
    setSolveStatus(null);
    try {
      const res = await onSolveName(solveInput.trim());
      if (res.correct) {
        setSolveInput('');
        setSolveTone('info');
        setSolveStatus('Exact match! Full country bonus awarded.');
      } else {
        setSolveTone('error');
        setSolveStatus(res.error || 'Not quite that country — check the revealed letters and try again!');
        playCue('wrongKey');
      }
    } finally {
      setBusy(false);
    }
  };

  // Group maskedCharacters into words split on ' '
  const words: string[][] = [];
  let current: string[] = [];
  for (const ch of board.maskedCharacters) {
    if (ch === ' ') {
      if (current.length > 0) words.push(current);
      current = [];
    } else {
      current.push(ch);
    }
  }
  if (current.length > 0) words.push(current);

  return (
    <div className="space-y-4">
      <ExpeditionVisual
        correctCount={board.correctLetters.length}
        missCount={board.incorrectLetters.length}
        pointsEarned={board.pointsEarned}
        remainingCount={board.maskedCharacters.filter((c) => c === '_').length}
        completed={board.completed}
      />

      {/* Masked Country Word Tiles */}
      <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-4 rounded-xl border border-[#2c386e] bg-[#0B111E] px-4 py-6">
        {words.map((word, wIdx) => (
          <div key={wIdx} className="flex flex-wrap items-center justify-center gap-1 sm:gap-1.5">
            {word.map((ch, cIdx) => {
              const isBlank = ch === '_';
              const isPunctuation = !isBlank && !/^[A-Z]$/.test(ch);
              const isJustRevealed = Boolean(
                flashLetter?.correct && ch === flashLetter.letter,
              );
              return (
                <div
                  key={`${wIdx}-${cIdx}`}
                  className={`flex h-10 w-7 sm:h-12 sm:w-10 items-center justify-center rounded-lg border-2 font-mono text-lg sm:text-xl font-extrabold transition-all ${
                    isBlank
                      ? 'border-[#33417a] bg-[#131a42] text-slate-500 shadow-inner'
                      : isPunctuation
                        ? 'border-transparent bg-transparent text-slate-300 w-5'
                        : isJustRevealed
                          ? 'border-amber-300 bg-emerald-500/30 text-amber-200 scale-110 shadow-[0_0_16px_rgba(250,204,21,0.35)]'
                          : 'border-emerald-400/70 bg-emerald-950/40 text-emerald-300'
                  }`}
                >
                  {isBlank ? '' : ch}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {/* Interactive QWERTY Keyboard */}
      <div className="space-y-1.5" role="group" aria-label="Letter keyboard">
        {KEYBOARD_ROWS.map((row, rIdx) => (
          <div key={rIdx} className="flex justify-center gap-1 sm:gap-1.5">
            {row.map((letter) => {
              const isCorrect = board.correctLetters.includes(letter);
              const isIncorrect = board.incorrectLetters.includes(letter);
              const used = isCorrect || isIncorrect;
              const isJustMissed = Boolean(
                flashLetter && !flashLetter.correct && flashLetter.letter === letter,
              );
              return (
                <button
                  key={letter}
                  type="button"
                  data-key={letter}
                  disabled={locked || used || busy}
                  onClick={() => void handleLetter(letter)}
                  aria-label={`Guess letter ${letter}${isCorrect ? ' (correct)' : isIncorrect ? ' (missed)' : ''}`}
                  className={`h-10 sm:h-11 min-w-0 sm:min-w-[38px] flex-1 max-w-[44px] rounded-lg border-2 font-mono text-sm font-extrabold transition-all ${
                    isCorrect
                      ? 'border-emerald-400/70 bg-emerald-500/25 text-emerald-200 cursor-not-allowed'
                      : isIncorrect
                        ? `border-rose-500/35 bg-rose-950/40 text-rose-400/60 cursor-not-allowed ${isJustMissed ? 'animate-shake' : ''}`
                        : locked
                          ? 'border-[#25334F] bg-[#11192B] text-slate-500 cursor-not-allowed'
                          : 'border-[#3a4784] bg-[#1a2457] text-slate-100 shadow-[0_2px_0_#0f1535] hover:border-amber-300 hover:bg-[#253273] active:translate-y-0.5'
                  }`}
                >
                  {letter}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      {/* Full Country Name Solve Form */}
      <form onSubmit={handleSolveSubmit} className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <input
            type="text"
            value={solveInput}
            onChange={(e) => setSolveInput(e.target.value)}
            disabled={locked || busy}
            placeholder={
              board.completed
                ? 'Board locked — waiting for rival...'
                : 'Know it already? Type full country name here…'
            }
            className="w-full rounded-lg border-2 border-[#33417a] bg-[#0e1438] px-3.5 py-2.5 text-sm text-white placeholder-slate-400 focus:border-amber-300 focus:outline-none disabled:opacity-55"
          />
          {board.completed && <Lock className="absolute right-3 top-3 h-4 w-4 text-emerald-400" />}
        </div>
        <button
          type="submit"
          disabled={locked || busy || solveInput.trim().length < 2}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
        >
          <Send className="h-4 w-4" />
          Solve Country
        </button>
      </form>

      {solveStatus && (
        <p
          role="status"
          className={`text-xs font-semibold text-center ${
            solveTone === 'info' ? 'text-emerald-300' : 'text-amber-300'
          }`}
        >
          {solveStatus}
        </p>
      )}
    </div>
  );
}
