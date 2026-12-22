import type { BotIdentity } from '../../src/shared/ai-types.js';
import type { CountryRecord, GameMode, HangmanBoardState } from '../../src/shared/types.js';
import type { ServerBorderChoice } from '../geo/country-store.js';
import { getDifficultyProfile } from './bot-difficulty.js';
import { getPersonalityProfile } from './bot-personalities.js';
import {
  decideBorderBattleAction,
  decideFlagRouletteAction,
  decideHangmanNextStep,
} from './bot-strategies.js';

export interface BotMatchActionSink {
  submitStandardAnswer: (answer: string) => Promise<void>;
  guessHangmanLetter: (letter: string) => Promise<HangmanBoardState | undefined>;
  solveHangmanName: (guess: string) => Promise<boolean>;
  getHangmanBoard: () => HangmanBoardState | undefined;
  isRoundActive: () => boolean;
}

export class BotResponseEngine {
  private activeTimers = new Map<string, Set<ReturnType<typeof setTimeout>>>();
  private acceleratedMatches = new Set<string>();
  private pendingActions = new Map<
    string,
    { timer: ReturnType<typeof setTimeout>; fireAtMs: number; callback: () => void }
  >();

  private trackTimer(matchId: string, timer: ReturnType<typeof setTimeout>): void {
    let set = this.activeTimers.get(matchId);
    if (!set) {
      set = new Set();
      this.activeTimers.set(matchId, set);
    }
    set.add(timer);
  }

  clearMatchTimers(matchId: string): void {
    this.acceleratedMatches.delete(matchId);
    this.pendingActions.delete(matchId);
    const set = this.activeTimers.get(matchId);
    if (!set) return;
    for (const t of set) {
      clearTimeout(t);
    }
    set.clear();
    this.activeTimers.delete(matchId);
  }

  /**
   * When the human player locks their answer first, cap remaining bot wait so
   * players never sit idle for 10+ seconds waiting on a round to finish.
   */
  accelerateRound(matchId: string): void {
    this.acceleratedMatches.add(matchId);
    const pending = this.pendingActions.get(matchId);
    if (!pending) return;
    const remainingMs = pending.fireAtMs - Date.now();
    if (remainingMs <= 1400) return;
    clearTimeout(pending.timer);
    this.pendingActions.delete(matchId);
    const shortDelay = 650 + Math.floor(Math.random() * 650);
    const timer = setTimeout(pending.callback, shortDelay);
    this.trackTimer(matchId, timer);
  }

  scheduleRoundActions(params: {
    matchId: string;
    roundId: string;
    roundEndsAtMs: number;
    mode: GameMode;
    targetCountry: CountryRecord;
    choices: ServerBorderChoice[] | null;
    bot: BotIdentity;
    sink: BotMatchActionSink;
  }): void {
    const { matchId, roundEndsAtMs, mode, targetCountry, choices, bot, sink } = params;
    const maxRemaining = Math.max(800, roundEndsAtMs - Date.now() - 400);

    if (mode === 'FLAG_ROULETTE') {
      const decision = decideFlagRouletteAction({
        targetCountry,
        difficulty: bot.difficulty,
        personality: bot.personality,
      });
      if (decision.shouldTimeout || !decision.selectedIso3) return;
      const delay = Math.min(decision.delayMs, maxRemaining);
      const callback = () => {
        this.pendingActions.delete(matchId);
        if (!sink.isRoundActive()) return;
        void sink.submitStandardAnswer(decision.selectedIso3!);
      };
      const timer = setTimeout(callback, delay);
      this.pendingActions.set(matchId, { timer, fireAtMs: Date.now() + delay, callback });
      this.trackTimer(matchId, timer);
      return;
    }

    if (mode === 'BORDER_BATTLE' && choices) {
      const decision = decideBorderBattleAction({
        targetCountry,
        choices,
        difficulty: bot.difficulty,
        personality: bot.personality,
      });
      if (decision.shouldTimeout || !decision.selectedChoiceId) return;
      const delay = Math.min(decision.delayMs, maxRemaining);
      const callback = () => {
        this.pendingActions.delete(matchId);
        if (!sink.isRoundActive()) return;
        void sink.submitStandardAnswer(decision.selectedChoiceId!);
      };
      const timer = setTimeout(callback, delay);
      this.pendingActions.set(matchId, { timer, fireAtMs: Date.now() + delay, callback });
      this.trackTimer(matchId, timer);
      return;
    }

    if (mode === 'COUNTRY_HANGMAN') {
      this.scheduleNextHangmanStep(matchId, roundEndsAtMs, bot, sink);
    }
  }

  private scheduleNextHangmanStep(
    matchId: string,
    roundEndsAtMs: number,
    bot: BotIdentity,
    sink: BotMatchActionSink
  ): void {
    const diff = getDifficultyProfile(bot.difficulty);
    const pers = getPersonalityProfile(bot.personality);
    const rawStep =
      diff.hangmanStepMinMs +
      Math.random() * (diff.hangmanStepMaxMs - diff.hangmanStepMinMs);
    const stepDelay = this.acceleratedMatches.has(matchId)
      ? 350 + Math.floor(Math.random() * 300)
      : Math.max(650, Math.round(rawStep * pers.speedMultiplier));

    if (Date.now() + stepDelay >= roundEndsAtMs - 300) {
      return;
    }

    const timer = setTimeout(async () => {
      if (!sink.isRoundActive()) return;
      const board = sink.getHangmanBoard();
      if (!board || board.completed) return;

      const step = decideHangmanNextStep({
        board,
        difficulty: bot.difficulty,
        personality: bot.personality,
      });

      if (step.action === 'guess_letter' && step.letter) {
        const updated = await sink.guessHangmanLetter(step.letter);
        if (updated && !updated.completed && sink.isRoundActive()) {
          this.scheduleNextHangmanStep(matchId, roundEndsAtMs, bot, sink);
        }
      } else if (step.action === 'solve_name' && step.solveGuess) {
        const solved = await sink.solveHangmanName(step.solveGuess);
        if (!solved && sink.isRoundActive()) {
          this.scheduleNextHangmanStep(matchId, roundEndsAtMs, bot, sink);
        }
      }
    }, stepDelay);

    this.trackTimer(matchId, timer);
  }
}
