export type EmoteCategory =
  | 'geography_reactions'
  | 'competitive_reactions'
  | 'celebration_friendly';

export type EmoteCollectionId =
  | 'globi_core'
  | 'seasonal_explorer'
  | 'cartographer_milestones';

export type BotEmotePersonality =
  | 'funny'
  | 'friendly'
  | 'confident'
  | 'competitive';

export interface EmoteCollectionMeta {
  id: EmoteCollectionId;
  name: string;
  description: string;
  released: boolean;
}

export interface EmoteDefinition {
  id: string;
  name: string;
  meaning: string;
  category: EmoteCategory;
  collectionId: EmoteCollectionId;
  unlockedByDefault: boolean;
  unlockRequirement?: string;
  staticFallbackPath: string;
  animationKey: string;
  durationMs: number;
}

export const EMOTE_DECK_SIZE = 8;
export const EMOTE_COOLDOWN_MS = 3000;
export const EMOTE_DISPLAY_MS = 2800;

export const EMOTE_COLLECTIONS: EmoteCollectionMeta[] = [
  {
    id: 'globi_core',
    name: 'Globi Classics & World Flair',
    description: 'All 24 animated Globi & country-flair emotes — unlocked free for every player.',
    released: true,
  },
  {
    id: 'seasonal_explorer',
    name: 'Seasonal Atlas Pack',
    description: 'Upcoming seasonal geography meme expressions (coming in future updates).',
    released: false,
  },
  {
    id: 'cartographer_milestones',
    name: 'Cartographer Milestones',
    description: 'Upcoming achievement-unlocked border and compass character emotes.',
    released: false,
  },
];

export const EMOTE_CATALOG: EmoteDefinition[] = [
  // 1-6: Funny geography reactions
  {
    id: 'geography_exe_stopped',
    name: 'Geography.exe Stopped',
    meaning: 'I made a terrible geography mistake.',
    category: 'geography_reactions',
    collectionId: 'globi_core',
    unlockedByDefault: true,
    staticFallbackPath: '/emotes/geography_exe_stopped.svg',
    animationKey: 'globi-facepalm',
    durationMs: 1500,
  },
  {
    id: 'map_upside_down',
    name: 'Map Upside Down',
    meaning: 'I have absolutely no idea.',
    category: 'geography_reactions',
    collectionId: 'globi_core',
    unlockedByDefault: true,
    staticFallbackPath: '/emotes/map_upside_down.svg',
    animationKey: 'globi-flip-map',
    durationMs: 1600,
  },
  {
    id: 'where_am_i',
    name: 'Where Am I?',
    meaning: 'Completely lost.',
    category: 'geography_reactions',
    collectionId: 'globi_core',
    unlockedByDefault: true,
    staticFallbackPath: '/emotes/where_am_i.svg',
    animationKey: 'globi-dizzy',
    durationMs: 1400,
  },
  {
    id: 'wrong_country_again',
    name: 'Wrong Country Again',
    meaning: 'That answer was embarrassing.',
    category: 'geography_reactions',
    collectionId: 'globi_core',
    unlockedByDefault: true,
    staticFallbackPath: '/emotes/wrong_country_again.svg',
    animationKey: 'globi-blush',
    durationMs: 1500,
  },
  {
    id: 'geography_genius',
    name: 'Geography Genius',
    meaning: 'I actually know my geography.',
    category: 'geography_reactions',
    collectionId: 'globi_core',
    unlockedByDefault: true,
    staticFallbackPath: '/emotes/geography_genius.svg',
    animationKey: 'globi-shades',
    durationMs: 1400,
  },
  {
    id: 'my_last_brain_cell',
    name: 'My Last Brain Cell',
    meaning: 'My brain is not working.',
    category: 'geography_reactions',
    collectionId: 'globi_core',
    unlockedByDefault: true,
    staticFallbackPath: '/emotes/my_last_brain_cell.svg',
    animationKey: 'globi-brain-bounce',
    durationMs: 1400,
  },

  // 7-12: Funny competitive reactions
  {
    id: 'cant_stop_laughing',
    name: "I Can't Stop Laughing",
    meaning: 'That was hilarious.',
    category: 'competitive_reactions',
    collectionId: 'globi_core',
    unlockedByDefault: true,
    staticFallbackPath: '/emotes/cant_stop_laughing.svg',
    animationKey: 'globi-laugh',
    durationMs: 1200,
  },
  {
    id: 'how_did_you_know',
    name: 'HOW DID YOU KNOW?!',
    meaning: 'Incredible answer.',
    category: 'competitive_reactions',
    collectionId: 'globi_core',
    unlockedByDefault: true,
    staticFallbackPath: '/emotes/how_did_you_know.svg',
    animationKey: 'globi-shock',
    durationMs: 1300,
  },
  {
    id: 'suspicious_globe',
    name: 'Suspicious Globe',
    meaning: 'That was suspiciously fast.',
    category: 'competitive_reactions',
    collectionId: 'globi_core',
    unlockedByDefault: true,
    staticFallbackPath: '/emotes/suspicious_globe.svg',
    animationKey: 'globi-squint',
    durationMs: 1600,
  },
  {
    id: 'i_was_so_close',
    name: 'I Was So Close',
    meaning: 'Almost got it.',
    category: 'competitive_reactions',
    collectionId: 'globi_core',
    unlockedByDefault: true,
    staticFallbackPath: '/emotes/i_was_so_close.svg',
    animationKey: 'globi-reach',
    durationMs: 1500,
  },
  {
    id: 'too_easy',
    name: 'Too Easy',
    meaning: 'That was easy.',
    category: 'competitive_reactions',
    collectionId: 'globi_core',
    unlockedByDefault: true,
    staticFallbackPath: '/emotes/too_easy.svg',
    animationKey: 'globi-spin-finger',
    durationMs: 1300,
  },
  {
    id: 'geography_tears',
    name: 'Geography Tears',
    meaning: 'I am having a terrible match.',
    category: 'competitive_reactions',
    collectionId: 'globi_core',
    unlockedByDefault: true,
    staticFallbackPath: '/emotes/geography_tears.svg',
    animationKey: 'globi-cry',
    durationMs: 1400,
  },

  // 13-16: Celebration and friendly reactions
  {
    id: 'atlas_champion',
    name: 'Atlas Champion',
    meaning: 'Victory!',
    category: 'celebration_friendly',
    collectionId: 'globi_core',
    unlockedByDefault: true,
    staticFallbackPath: '/emotes/atlas_champion.svg',
    animationKey: 'globi-trophy',
    durationMs: 1500,
  },
  {
    id: 'respect',
    name: 'Respect',
    meaning: 'Well played.',
    category: 'celebration_friendly',
    collectionId: 'globi_core',
    unlockedByDefault: true,
    staticFallbackPath: '/emotes/respect.svg',
    animationKey: 'globi-salute',
    durationMs: 1400,
  },
  {
    id: 'brain_explosion',
    name: 'Brain Explosion',
    meaning: 'That was an unbelievable answer.',
    category: 'celebration_friendly',
    collectionId: 'globi_core',
    unlockedByDefault: true,
    staticFallbackPath: '/emotes/brain_explosion.svg',
    animationKey: 'globi-explode',
    durationMs: 1600,
  },
  {
    id: 'good_game',
    name: 'Good Game',
    meaning: 'Friendly match conclusion.',
    category: 'celebration_friendly',
    collectionId: 'globi_core',
    unlockedByDefault: true,
    staticFallbackPath: '/emotes/good_game.svg',
    animationKey: 'globi-wave',
    durationMs: 1400,
  },

  // 17-24: Bold country-themed & swagger reactions
  {
    id: 'liberty_blaster',
    name: 'Freedom Blaster',
    meaning: 'Stars, shades, and full-send firepower!',
    category: 'competitive_reactions',
    collectionId: 'globi_core',
    unlockedByDefault: true,
    staticFallbackPath: '/emotes/liberty_blaster.svg',
    animationKey: 'globi-pop-blaster',
    durationMs: 1200,
  },
  {
    id: 'maple_chill',
    name: 'Maple Chill',
    meaning: 'Cool under pressure, zero panic.',
    category: 'geography_reactions',
    collectionId: 'globi_core',
    unlockedByDefault: true,
    staticFallbackPath: '/emotes/maple_chill.svg',
    animationKey: 'globi-bob',
    durationMs: 1500,
  },
  {
    id: 'tea_time_sip',
    name: 'Sipping Tea',
    meaning: 'Watching you miss like a proper gentleperson.',
    category: 'competitive_reactions',
    collectionId: 'globi_core',
    unlockedByDefault: true,
    staticFallbackPath: '/emotes/tea_time_sip.svg',
    animationKey: 'globi-squint',
    durationMs: 1500,
  },
  {
    id: 'samurai_focus',
    name: 'Laser Focus',
    meaning: 'Locked in — pure speed mode.',
    category: 'competitive_reactions',
    collectionId: 'globi_core',
    unlockedByDefault: true,
    staticFallbackPath: '/emotes/samurai_focus.svg',
    animationKey: 'globi-shock',
    durationMs: 1200,
  },
  {
    id: 'samba_party',
    name: 'Carnival Flex',
    meaning: 'Dancing on the leaderboard!',
    category: 'celebration_friendly',
    collectionId: 'globi_core',
    unlockedByDefault: true,
    staticFallbackPath: '/emotes/samba_party.svg',
    animationKey: 'globi-trophy',
    durationMs: 1300,
  },
  {
    id: 'viking_roar',
    name: 'Viking Roar',
    meaning: 'Unstoppable battle cry!',
    category: 'competitive_reactions',
    collectionId: 'globi_core',
    unlockedByDefault: true,
    staticFallbackPath: '/emotes/viking_roar.svg',
    animationKey: 'globi-laugh',
    durationMs: 1200,
  },
  {
    id: 'pyramid_mystic',
    name: 'Ancient Wisdom',
    meaning: 'Reading borders like hieroglyphs.',
    category: 'geography_reactions',
    collectionId: 'globi_core',
    unlockedByDefault: true,
    staticFallbackPath: '/emotes/pyramid_mystic.svg',
    animationKey: 'globi-shades',
    durationMs: 1400,
  },
  {
    id: 'spartan_clutch',
    name: 'Clutch Mode',
    meaning: 'Shield up, last-second comeback!',
    category: 'celebration_friendly',
    collectionId: 'globi_core',
    unlockedByDefault: true,
    staticFallbackPath: '/emotes/spartan_clutch.svg',
    animationKey: 'globi-salute',
    durationMs: 1300,
  },

  // Future locked collection placeholders (zero paid loot boxes)
  {
    id: 'frosty_compass',
    name: 'Frosty Compass',
    meaning: 'Upcoming winter explorer milestone emote.',
    category: 'geography_reactions',
    collectionId: 'seasonal_explorer',
    unlockedByDefault: false,
    unlockRequirement: 'Upcoming Seasonal Explorer Update',
    staticFallbackPath: '/emotes/where_am_i.svg',
    animationKey: 'globi-dizzy',
    durationMs: 1500,
  },
  {
    id: 'border_legend_crown',
    name: 'Border Legend Crown',
    meaning: 'Upcoming Cartographer achievement emote.',
    category: 'celebration_friendly',
    collectionId: 'cartographer_milestones',
    unlockedByDefault: false,
    unlockRequirement: 'Win 50 Border Battle Matches (Future Collection)',
    staticFallbackPath: '/emotes/atlas_champion.svg',
    animationKey: 'globi-trophy',
    durationMs: 1500,
  },
];

export const NEW_EMOTE_IDS = new Set<string>([
  'liberty_blaster',
  'maple_chill',
  'tea_time_sip',
  'samurai_focus',
  'samba_party',
  'viking_roar',
  'pyramid_mystic',
  'spartan_clutch',
]);

export const DEFAULT_EQUIPPED_EMOTES: string[] = [
  'liberty_blaster',
  'viking_roar',
  'samurai_focus',
  'tea_time_sip',
  'samba_party',
  'cant_stop_laughing',
  'how_did_you_know',
  'spartan_clutch',
];

export function getEmoteById(id: string): EmoteDefinition | undefined {
  return EMOTE_CATALOG.find((e) => e.id === id);
}

export function getUnlockedLaunchEmotes(): EmoteDefinition[] {
  return EMOTE_CATALOG.filter((e) => e.unlockedByDefault);
}

export function isValidEquippedDeck(ids: string[]): boolean {
  if (!Array.isArray(ids) || ids.length !== EMOTE_DECK_SIZE) return false;
  if (new Set(ids).size !== EMOTE_DECK_SIZE) return false;
  return ids.every((id) => {
    const emote = getEmoteById(id);
    return Boolean(emote && emote.unlockedByDefault);
  });
}
