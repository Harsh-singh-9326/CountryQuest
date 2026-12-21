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

  private trackTimer(matchId: string, timer: ReturnType<typeof setTimeout>): void {
    let set = this.activeTimers.get(matchId);
    if (!set) {
      set = new Set();
      this.activeTimers.set(matchId, set);
    }
    set.add(timer);
  }

  clearMatchTimers(matchId: string): void {
    const set = this.activeTimers.get(matchId);
    if (!set) return;
    for (const t of set) {
      clearTimeout(t);
    }
    set.clear();
    this.activeTimers.delete(matchId);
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
      const timer = setTimeout(() => {
        if (!sink.isRoundActive()) return;
        void sink.submitStandardAnswer(decision.selectedIso3!);
      }, delay);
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
      const timer = setTimeout(() => {
        if (!sink.isRoundActive()) return;
        void sink.submitStandardAnswer(decision.selectedChoiceId!);
      }, delay);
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
    const stepDelay = Math.max(650, Math.round(rawStep * pers.speedMultiplier));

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
