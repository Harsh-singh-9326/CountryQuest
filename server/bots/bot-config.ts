import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import type {
  BotCountryRecord,
  BotDifficulty,
  BotDifficultyProfile,
  BotPersonality,
  BotPersonalityProfile,
} from '../../src/shared/ai-types.js';
import type { GameMode } from '../../src/shared/types.js';

export interface BotIdentityBlueprint {
  id: string;
  username: string;
  avatarUrl: string;
  defaultCountryIso3: string;
  difficulty: BotDifficulty;
  personality: BotPersonality;
  favoriteMode: GameMode;
}

export interface BotSystemConfig {
  enabledModes: GameMode[];
  countrySelection: {
    associationWeight: number;
    randomWeight: number;
    recentHistoryLimit: number;
  };
  countries: BotCountryRecord[];
  associations: Record<string, string[]>;
  difficulties: Record<BotDifficulty, BotDifficultyProfile>;
  personalities: Record<BotPersonality, BotPersonalityProfile>;
  identities: BotIdentityBlueprint[];
}

export const BotConfigUpdateSchema = z
  .object({
    enabledModes: z
      .array(z.enum(['FLAG_ROULETTE', 'COUNTRY_HANGMAN', 'BORDER_BATTLE']))
      .min(1)
      .optional(),
    countrySelection: z
      .object({
        associationWeight: z.number().min(0).max(1),
        randomWeight: z.number().min(0).max(1),
        recentHistoryLimit: z.number().int().min(0).max(20),
      })
      .optional(),
    difficulties: z
      .partialRecord(
        z.enum(['easy', 'medium', 'hard', 'expert']),
        z
          .object({
            key: z.enum(['easy', 'medium', 'hard', 'expert']),
            label: z.string(),
            targetAccuracyMin: z.number().min(0.1).max(0.99),
            targetAccuracyMax: z.number().min(0.1).max(0.99),
            responseMinMs: z.number().int().min(500).max(18000),
            responseMaxMs: z.number().int().min(800).max(19500),
            timeoutProbability: z.number().min(0).max(0.5),
            hangmanStepMinMs: z.number().int().min(400).max(6000),
            hangmanStepMaxMs: z.number().int().min(600).max(8000),
            hangmanNoiseProbability: z.number().min(0).max(0.8),
          })
          .refine(
            (d) =>
              d.responseMaxMs >= d.responseMinMs &&
              d.targetAccuracyMax >= d.targetAccuracyMin &&
              d.hangmanStepMaxMs >= d.hangmanStepMinMs,
            'Invalid difficulty range',
          ),
      )
      .optional(),
  })
  .strict();

let cachedBotConfig: BotSystemConfig | null = null;

function configPath(): string {
  return path.resolve(process.cwd(), 'data', 'bot-config.json');
}

function overridesPath() {
  return path.resolve(process.cwd(), 'data', 'runtime', 'bots.json');
}
export function getBotConfig(): BotSystemConfig {
  if (!cachedBotConfig) {
    const raw = fs.readFileSync(configPath(), 'utf8');
    const file = overridesPath();
    const overrides = fs.existsSync(file)
      ? BotConfigUpdateSchema.parse(JSON.parse(fs.readFileSync(file, 'utf8')))
      : {};
    const base = JSON.parse(raw) as BotSystemConfig;
    cachedBotConfig = {
      ...base,
      ...overrides,
      difficulties: { ...base.difficulties, ...overrides.difficulties },
    };
  }
  return cachedBotConfig;
}

export function updateBotConfig(patch: z.infer<typeof BotConfigUpdateSchema>): BotSystemConfig {
  const current = getBotConfig();
  const next: BotSystemConfig = {
    ...current,
    ...(patch.enabledModes ? { enabledModes: patch.enabledModes } : {}),
    ...(patch.countrySelection ? { countrySelection: patch.countrySelection } : {}),
    ...(patch.difficulties
      ? { difficulties: { ...current.difficulties, ...patch.difficulties } }
      : {}),
  };
  const file = overridesPath();
  const tmp = file + '.' + process.pid + '.tmp';
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const { enabledModes, countrySelection, difficulties } = next;
  fs.writeFileSync(tmp, JSON.stringify({ enabledModes, countrySelection, difficulties }));
  fs.renameSync(tmp, file);
  cachedBotConfig = null;
  return getBotConfig();
}

export function resetBotConfigCache(): void {
  cachedBotConfig = null;
}
