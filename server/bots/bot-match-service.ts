import crypto from 'node:crypto';
import type {
  BotCountrySelectionMode,
  BotDifficulty,
  BotIdentity,
} from '../../src/shared/ai-types.js';
import type { GameMode } from '../../src/shared/types.js';
import type { MatchManager } from '../game/match-manager.js';
import { getBotConfig, resetBotConfigCache } from './bot-config.js';
import { generateRandomBotIdentity, getBotIdentityById } from './bot-identities.js';

export interface StartAiBattleOptions {
  humanPlayerId: string;
  botId?: string;
  randomizeBot?: boolean;
  difficulty: BotDifficulty;
  countrySelectionMode: BotCountrySelectionMode;
  preferredCountryIso3?: string;
  botCountryIso3?: string;
  mode: 'RANDOM' | GameMode;
}

export class BotMatchService {
  private matchManager: MatchManager;

  constructor(matchManager: MatchManager) {
    this.matchManager = matchManager;
  }

  resolveBotForBattle(options: StartAiBattleOptions): BotIdentity {
    if (!options.randomizeBot && options.botId) {
      const found = getBotIdentityById(options.botId, {
        difficulty: options.difficulty,
        countrySelectionMode: options.countrySelectionMode,
        preferredCountryIso3: options.preferredCountryIso3,
        botCountryIso3: options.botCountryIso3,
      });
      if (found) return found;
    }

    return generateRandomBotIdentity({
      difficulty: options.difficulty,
      countrySelectionMode: options.countrySelectionMode,
      preferredCountryIso3: options.preferredCountryIso3,
      botCountryIso3: options.botCountryIso3,
    });
  }

  resolveGameMode(requested: 'RANDOM' | GameMode): GameMode {
    const cfg = getBotConfig();
    const enabled = cfg.enabledModes;
    if (requested !== 'RANDOM' && enabled.includes(requested)) {
      return requested;
    }
    return enabled[crypto.randomInt(0, enabled.length)];
  }

  async startAiBattle(
    options: StartAiBattleOptions,
  ): Promise<{ matchId: string; bot: BotIdentity }> {
    resetBotConfigCache();
    const bot = this.resolveBotForBattle(options);
    const mode = this.resolveGameMode(options.mode);
    const match = await this.matchManager.createAiMatch({
      humanPlayerId: options.humanPlayerId,
      bot,
      mode,
    });
    return { matchId: match.matchId, bot };
  }
}
