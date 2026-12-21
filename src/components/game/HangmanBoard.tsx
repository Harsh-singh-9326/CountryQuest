'use client';

import { CheckCircle2, Lock, Send } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { HangmanBoardState } from '../../shared/types';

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

export function HangmanBoard({
  board,
  disabled = false,
  onGuessLetter,
  onSolveName,
}: HangmanBoardProps) {
  const [solveInput, setSolveInput] = useState('');
  const [solveStatus, setSolveStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const locked = disabled || board.completed;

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
      if (locked) return;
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
      } else {
        setSolveStatus(res.error || 'Not quite — keep guessing letters or try another name.');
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
    <div className="space-y-5">
      {/* Status & Score Pill */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#25334F] bg-[#11192B] px-4 py-2.5">
        <div className="flex items-center gap-2 text-sm">
          {board.completed ? (
            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
              Word Solved & Locked
            </span>
          ) : (
            <span className="text-slate-300">
              Uncover letters (+10 unique) or solve full name (+50 + speed bonus)
            </span>
          )}
        </div>
        <div className="flex items-center gap-3 text-xs font-mono">
          <span className="text-emerald-400">
            Correct: {board.correctLetters.length}
          </span>
          <span className="text-rose-400">
            Missed: {board.incorrectLetters.length}
          </span>
          <span className="rounded bg-[#182238] px-2 py-0.5 text-blue-300">
            +{board.pointsEarned} pts
          </span>
        </div>
      </div>

      {/* Masked Country Word Tiles */}
      <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-4 rounded-xl border border-[#25334F] bg-[#0B111E] px-4 py-7">
        {words.map((word, wIdx) => (
          <div key={wIdx} className="flex flex-wrap items-center justify-center gap-1.5">
            {word.map((ch, cIdx) => {
              const isBlank = ch === '_';
              const isPunctuation = !isBlank && !/^[A-Z]$/.test(ch);
              return (
                <div
                  key={`${wIdx}-${cIdx}`}
                  className={`flex h-11 w-9 sm:h-12 sm:w-10 items-center justify-center rounded-lg border font-mono text-lg sm:text-xl font-bold transition-all ${
                    isBlank
                      ? 'border-[#25334F] bg-[#11192B] text-slate-500'
                      : isPunctuation
                      ? 'border-transparent bg-transparent text-slate-300 w-5'
                      : 'border-emerald-500/50 bg-emerald-950/30 text-emerald-300'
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
      <div className="space-y-2">
        {KEYBOARD_ROWS.map((row, rIdx) => (
          <div key={rIdx} className="flex justify-center gap-1.5">
            {row.map((letter) => {
              const isCorrect = board.correctLetters.includes(letter);
              const isIncorrect = board.incorrectLetters.includes(letter);
              const used = isCorrect || isIncorrect;
              return (
                <button
                  key={letter}
                  type="button"
                  disabled={locked || used || busy}
                  onClick={() => void handleLetter(letter)}
                  className={`h-10 min-w-[30px] sm:min-w-[38px] flex-1 max-w-[44px] rounded-md border font-mono text-sm font-semibold transition-colors ${
                    isCorrect
                      ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-300 cursor-not-allowed'
                      : isIncorrect
                      ? 'border-rose-500/30 bg-rose-950/30 text-rose-400/50 cursor-not-allowed'
                      : locked
                      ? 'border-[#25334F] bg-[#11192B] text-slate-500 cursor-not-allowed'
                      : 'border-[#25334F] bg-[#182238] text-slate-100 hover:border-blue-500 hover:bg-blue-600/20 active:scale-95'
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
                ? 'Board locked — waiting for opponent'
                : 'Know it already? Type full country name...'
            }
            className="w-full rounded-lg border border-[#25334F] bg-[#11192B] px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none disabled:opacity-50"
          />
          {board.completed && (
            <Lock className="absolute right-3 top-3 h-4 w-4 text-emerald-400" />
          )}
        </div>
        <button
          type="submit"
          disabled={locked || busy || solveInput.trim().length < 2}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Send className="h-4 w-4" />
          Solve Country
        </button>
      </form>

      {solveStatus && (
        <p className="text-xs text-amber-300 text-center">{solveStatus}</p>
      )}
    </div>
  );
}
