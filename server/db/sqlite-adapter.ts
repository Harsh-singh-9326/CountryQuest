import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSync as DatabaseSyncType } from 'node:sqlite';
import { DEFAULT_EQUIPPED_EMOTES } from '../../src/shared/emotes.js';
import { getEloTier } from '../../src/shared/elo.js';
import type {
  AiMatchSummary,
  AiPlayerStats,
  BotDifficulty,
  BotPersonality,
} from '../../src/shared/ai-types.js';
import type {
  CountryRankingEntry,
  GameMode,
  LeaderboardEntry,
  MatchHistorySummary,
  MatchState,
  PlayerProfileData,
  PlayerSummary,
} from '../../src/shared/types.js';
import { getAllCountries } from '../geo/country-store.js';
import type {
  AuthUserRecord,
  CreateMatchInput,
  CreateRoundInput,
  DailyAttemptRecord,
  DailyChallengeRecord,
  DatabaseRepository,
  FinalizeMatchInput,
  FriendshipRecord,
  MatchDetailRecord,
  SaveAnswerInput,
  UserEmoteDeckRecord,
  UserSettingsInput,
  UserSettingsRecord,
} from './types.js';

export function getUtcPeriodKeys(now = new Date()): {
  weekKey: string;
  monthKey: string;
} {
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  const monthKey = `${year}-${month}`;

  // ISO week number
  const d = new Date(Date.UTC(year, now.getUTCMonth(), now.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  const weekKey = `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
  return { weekKey, monthKey };
}

export class SqliteAdapter implements DatabaseRepository {
  private db!: DatabaseSyncType;
  private readonly dbPath: string;

  constructor(dbPath: string) {
    this.dbPath = dbPath;
  }

  async init(): Promise<void> {
    const { DatabaseSync } = await import('node:sqlite');
    fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
    this.db = new DatabaseSync(this.dbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.db.exec('PRAGMA busy_timeout = 5000;');

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS local_credentials (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS profiles (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE,
        avatar_url TEXT NOT NULL DEFAULT '/avatars/globe.svg',
        country_iso2 TEXT,
        country_iso3 TEXT,
        country_name TEXT,
        flag_url TEXT,
        is_guest INTEGER NOT NULL DEFAULT 0,
        preferred_region TEXT NOT NULL DEFAULT 'global',
        sound_enabled INTEGER NOT NULL DEFAULT 1,
        animations_enabled INTEGER NOT NULL DEFAULT 1,
        equipped_emotes TEXT NOT NULL DEFAULT '[]',
        favorite_emotes TEXT NOT NULL DEFAULT '[]',
        mute_emotes INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_profiles_username_lower ON profiles(LOWER(username));

      CREATE TABLE IF NOT EXISTS player_stats (
        player_id TEXT PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
        wins INTEGER NOT NULL DEFAULT 0,
        losses INTEGER NOT NULL DEFAULT 0,
        draws INTEGER NOT NULL DEFAULT 0,
        total_matches INTEGER NOT NULL DEFAULT 0,
        highest_score INTEGER NOT NULL DEFAULT 0,
        current_win_streak INTEGER NOT NULL DEFAULT 0,
        best_win_streak INTEGER NOT NULL DEFAULT 0,
        flag_roulette_matches INTEGER NOT NULL DEFAULT 0,
        country_hangman_matches INTEGER NOT NULL DEFAULT 0,
        border_battle_matches INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS player_ratings (
        player_id TEXT PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
        rating INTEGER NOT NULL DEFAULT 1000,
        weekly_score INTEGER NOT NULL DEFAULT 0,
        monthly_score INTEGER NOT NULL DEFAULT 0,
        weekly_period_key TEXT NOT NULL,
        monthly_period_key TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_player_ratings_global ON player_ratings(rating DESC, updated_at ASC);

      CREATE TABLE IF NOT EXISTS rating_history (
        id TEXT PRIMARY KEY,
        player_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        match_id TEXT,
        rating_before INTEGER NOT NULL,
        rating_after INTEGER NOT NULL,
        delta INTEGER NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_rating_history_player ON rating_history(player_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS game_modes (
        code TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT NOT NULL,
        rounds_per_match INTEGER NOT NULL DEFAULT 5,
        round_duration_sec INTEGER NOT NULL DEFAULT 20
      );

      CREATE TABLE IF NOT EXISTS countries (
        iso3 TEXT PRIMARY KEY,
        iso2 TEXT NOT NULL UNIQUE,
        numeric_code TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        official_name TEXT NOT NULL,
        region TEXT NOT NULL,
        subregion TEXT NOT NULL,
        flag_url TEXT NOT NULL,
        accepted_names TEXT NOT NULL,
        eligible_flag_roulette INTEGER NOT NULL,
        eligible_country_hangman INTEGER NOT NULL,
        eligible_border_battle INTEGER NOT NULL,
        sovereignty_status TEXT NOT NULL DEFAULT 'sovereign'
      );

      CREATE TABLE IF NOT EXISTS matches (
        id TEXT PRIMARY KEY,
        mode TEXT NOT NULL,
        state TEXT NOT NULL,
        player1_id TEXT NOT NULL REFERENCES profiles(id),
        player2_id TEXT NOT NULL REFERENCES profiles(id),
        player1_score INTEGER NOT NULL DEFAULT 0,
        player2_score INTEGER NOT NULL DEFAULT 0,
        winner_id TEXT REFERENCES profiles(id),
        is_draw INTEGER NOT NULL DEFAULT 0,
        abandonment_reason TEXT,
        rating_applied INTEGER NOT NULL DEFAULT 0,
        started_at TEXT,
        completed_at TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_matches_players ON matches(player1_id, player2_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS match_rounds (
        id TEXT PRIMARY KEY,
        match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
        round_number INTEGER NOT NULL,
        country_iso3 TEXT NOT NULL,
        choices_json TEXT,
        started_at TEXT NOT NULL,
        ends_at TEXT NOT NULL,
        completed_at TEXT,
        UNIQUE(match_id, round_number)
      );

      CREATE TABLE IF NOT EXISTS player_answers (
        id TEXT PRIMARY KEY,
        match_id TEXT NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
        round_id TEXT NOT NULL REFERENCES match_rounds(id) ON DELETE CASCADE,
        player_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        submitted_answer TEXT,
        is_correct INTEGER NOT NULL DEFAULT 0,
        points_awarded INTEGER NOT NULL DEFAULT 0,
        base_points INTEGER NOT NULL DEFAULT 0,
        first_bonus INTEGER NOT NULL DEFAULT 0,
        speed_bonus INTEGER NOT NULL DEFAULT 0,
        response_time_ms INTEGER,
        received_at TEXT NOT NULL,
        UNIQUE(round_id, player_id)
      );

      CREATE TABLE IF NOT EXISTS leaderboard_snapshots (
        id TEXT PRIMARY KEY,
        period_type TEXT NOT NULL,
        period_key TEXT NOT NULL,
        player_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        rank INTEGER NOT NULL,
        rating INTEGER NOT NULL,
        period_score INTEGER NOT NULL,
        captured_at TEXT NOT NULL,
        UNIQUE(period_type, period_key, player_id)
      );

      CREATE TABLE IF NOT EXISTS daily_challenges (
        id TEXT PRIMARY KEY,
        challenge_date TEXT NOT NULL UNIQUE,
        mode TEXT NOT NULL,
        country_iso3 TEXT NOT NULL,
        choices_json TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS daily_challenge_attempts (
        id TEXT PRIMARY KEY,
        daily_challenge_id TEXT NOT NULL REFERENCES daily_challenges(id) ON DELETE CASCADE,
        player_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        submitted_answer TEXT,
        is_correct INTEGER NOT NULL DEFAULT 0,
        score INTEGER NOT NULL DEFAULT 0,
        response_time_ms INTEGER NOT NULL,
        completed_at TEXT NOT NULL,
        UNIQUE(daily_challenge_id, player_id)
      );

      CREATE TABLE IF NOT EXISTS friendships (
        id TEXT PRIMARY KEY,
        requester_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        addressee_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        status TEXT NOT NULL DEFAULT 'pending',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(requester_id, addressee_id)
      );

      CREATE TABLE IF NOT EXISTS ai_matches (
        id TEXT PRIMARY KEY,
        human_player_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
        bot_id TEXT NOT NULL,
        bot_username TEXT NOT NULL,
        bot_avatar_url TEXT NOT NULL,
        bot_country_iso3 TEXT NOT NULL,
        bot_country_name TEXT NOT NULL,
        bot_flag_url TEXT NOT NULL,
        bot_difficulty TEXT NOT NULL,
        bot_personality TEXT NOT NULL,
        mode TEXT NOT NULL,
        state TEXT NOT NULL,
        human_score INTEGER NOT NULL DEFAULT 0,
        bot_score INTEGER NOT NULL DEFAULT 0,
        winner_type TEXT NOT NULL,
        human_accuracy INTEGER NOT NULL DEFAULT 0,
        bot_accuracy INTEGER NOT NULL DEFAULT 0,
        rounds_json TEXT NOT NULL DEFAULT '[]',
        started_at TEXT,
        completed_at TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_ai_matches_player ON ai_matches(human_player_id, completed_at DESC);

      CREATE TABLE IF NOT EXISTS ai_player_stats (
        player_id TEXT PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
        matches_played INTEGER NOT NULL DEFAULT 0,
        wins INTEGER NOT NULL DEFAULT 0,
        losses INTEGER NOT NULL DEFAULT 0,
        draws INTEGER NOT NULL DEFAULT 0,
        highest_score INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL
      );
    `);

    const profileCols = this.db.prepare("PRAGMA table_info('profiles')").all() as Array<{
      name: string;
    }>;
    const colNames = new Set(profileCols.map((c) => c.name));
    if (!colNames.has('equipped_emotes')) {
      this.db.exec("ALTER TABLE profiles ADD COLUMN equipped_emotes TEXT NOT NULL DEFAULT '[]';");
    }
    if (!colNames.has('favorite_emotes')) {
      this.db.exec("ALTER TABLE profiles ADD COLUMN favorite_emotes TEXT NOT NULL DEFAULT '[]';");
    }
    if (!colNames.has('mute_emotes')) {
      this.db.exec('ALTER TABLE profiles ADD COLUMN mute_emotes INTEGER NOT NULL DEFAULT 0;');
    }
    if (!colNames.has('country_iso2')) {
      this.db.exec('ALTER TABLE profiles ADD COLUMN country_iso2 TEXT;');
    }
    if (!colNames.has('country_iso3')) {
      this.db.exec('ALTER TABLE profiles ADD COLUMN country_iso3 TEXT;');
    }
    if (!colNames.has('country_name')) {
      this.db.exec('ALTER TABLE profiles ADD COLUMN country_name TEXT;');
    }
    if (!colNames.has('flag_url')) {
      this.db.exec('ALTER TABLE profiles ADD COLUMN flag_url TEXT;');
    }
    if (!colNames.has('is_guest')) {
      this.db.exec('ALTER TABLE profiles ADD COLUMN is_guest INTEGER NOT NULL DEFAULT 0;');
    }

    this.seedReferenceData();
  }

  private seedReferenceData(): void {
    const insertMode = this.db.prepare(`
      INSERT OR IGNORE INTO game_modes (code, name, description, rounds_per_match, round_duration_sec)
      VALUES (?, ?, ?, 5, 20)
    `);
    insertMode.run(
      'FLAG_ROULETTE',
      'Flag Roulette',
      'Identify the country from its national flag on an interactive world map.',
    );
    insertMode.run(
      'COUNTRY_HANGMAN',
      'Country Hangman',
      'Guess the hidden country name simultaneously on independent boards.',
    );
    insertMode.run(
      'BORDER_BATTLE',
      'Border Battle',
      'Match a country silhouette to one of four national flags.',
    );

    const existingCount = this.db.prepare('SELECT COUNT(*) AS cnt FROM countries').get() as {
      cnt: number;
    };
    const countries = getAllCountries();
    if (existingCount.cnt !== countries.length) {
      const upsertCountry = this.db.prepare(`
        INSERT OR REPLACE INTO countries (
          iso3, iso2, numeric_code, name, official_name, region, subregion,
          flag_url, accepted_names, eligible_flag_roulette, eligible_country_hangman,
          eligible_border_battle, sovereignty_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'sovereign')
      `);
      this.db.exec('BEGIN IMMEDIATE;');
      try {
        for (const c of countries) {
          upsertCountry.run(
            c.iso3,
            c.iso2,
            c.numericCode,
            c.name,
            c.officialName,
            c.region,
            c.subregion,
            c.flagUrl,
            JSON.stringify(c.acceptedNames),
            c.eligibleFlagRoulette ? 1 : 0,
            c.eligibleCountryHangman ? 1 : 0,
            c.eligibleBorderBattle ? 1 : 0,
          );
        }
        this.db.exec('COMMIT;');
      } catch (err) {
        this.db.exec('ROLLBACK;');
        throw err;
      }
    }
  }

  async close(): Promise<void> {
    if (this.db) {
      this.db.close();
    }
  }

  async healthCheck(): Promise<boolean> {
    try {
      const row = this.db.prepare('SELECT 1 AS ok').get() as { ok: number };
      return row?.ok === 1;
    } catch {
      return false;
    }
  }

  async createLocalUser(params: {
    id: string;
    email: string;
    username: string;
    passwordHash: string;
    avatarUrl?: string;
    countryIso2?: string;
    countryIso3?: string;
    countryName?: string;
    flagUrl?: string;
  }): Promise<AuthUserRecord> {
    const now = new Date().toISOString();
    const { weekKey, monthKey } = getUtcPeriodKeys();
    const avatarUrl = params.avatarUrl || '/avatars/globe.svg';
    const emailLower = params.email.trim().toLowerCase();

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.db
        .prepare(
          'INSERT INTO local_credentials (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)',
        )
        .run(params.id, emailLower, params.passwordHash, now);

      this.db
        .prepare(
          `INSERT INTO profiles (
            id, username, avatar_url, country_iso2, country_iso3, country_name, flag_url, is_guest, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
        )
        .run(
          params.id,
          params.username,
          avatarUrl,
          params.countryIso2 ?? null,
          params.countryIso3 ?? null,
          params.countryName ?? null,
          params.flagUrl ?? null,
          now,
          now,
        );

      this.db
        .prepare('INSERT INTO player_stats (player_id, updated_at) VALUES (?, ?)')
        .run(params.id, now);

      this.db
        .prepare(
          'INSERT INTO player_ratings (player_id, rating, weekly_score, monthly_score, weekly_period_key, monthly_period_key, updated_at) VALUES (?, 1000, 0, 0, ?, ?, ?)',
        )
        .run(params.id, weekKey, monthKey, now);

      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }

    return {
      id: params.id,
      email: emailLower,
      username: params.username,
      avatarUrl,
    };
  }

  async createGuestUser(params: {
    id: string;
    username: string;
    avatarUrl?: string;
    countryIso2?: string;
    countryIso3?: string;
    countryName?: string;
    flagUrl?: string;
  }): Promise<AuthUserRecord> {
    const now = new Date().toISOString();
    const { weekKey, monthKey } = getUtcPeriodKeys();
    const avatarUrl = params.avatarUrl || '/avatars/globe.svg';

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.db
        .prepare(
          `INSERT INTO profiles (
            id, username, avatar_url, country_iso2, country_iso3, country_name, flag_url, is_guest, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
        )
        .run(
          params.id,
          params.username,
          avatarUrl,
          params.countryIso2 ?? null,
          params.countryIso3 ?? null,
          params.countryName ?? null,
          params.flagUrl ?? null,
          now,
          now,
        );

      this.db
        .prepare('INSERT INTO player_stats (player_id, updated_at) VALUES (?, ?)')
        .run(params.id, now);

      this.db
        .prepare(
          'INSERT INTO player_ratings (player_id, rating, weekly_score, monthly_score, weekly_period_key, monthly_period_key, updated_at) VALUES (?, 1000, 0, 0, ?, ?, ?)',
        )
        .run(params.id, weekKey, monthKey, now);

      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }

    return {
      id: params.id,
      email: `${params.id}@guest.local`,
      username: params.username,
      avatarUrl,
    };
  }

  async ensureExternalUserProfile(params: {
    id: string;
    email: string;
    username: string;
    avatarUrl?: string;
    countryIso2?: string;
    countryIso3?: string;
    countryName?: string;
    flagUrl?: string;
  }): Promise<AuthUserRecord> {
    const existing = this.db
      .prepare('SELECT id, username, avatar_url FROM profiles WHERE id = ?')
      .get(params.id) as { id: string; username: string; avatar_url: string } | undefined;

    if (existing) {
      return {
        id: existing.id,
        email: params.email,
        username: existing.username,
        avatarUrl: existing.avatar_url,
      };
    }

    const now = new Date().toISOString();
    const { weekKey, monthKey } = getUtcPeriodKeys();
    const avatarUrl = params.avatarUrl || '/avatars/globe.svg';

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.db
        .prepare(
          `INSERT INTO profiles (
            id, username, avatar_url, country_iso2, country_iso3, country_name, flag_url, is_guest, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
        )
        .run(
          params.id,
          params.username,
          avatarUrl,
          params.countryIso2 ?? null,
          params.countryIso3 ?? null,
          params.countryName ?? null,
          params.flagUrl ?? null,
          now,
          now,
        );

      this.db
        .prepare('INSERT INTO player_stats (player_id, updated_at) VALUES (?, ?)')
        .run(params.id, now);

      this.db
        .prepare(
          'INSERT INTO player_ratings (player_id, rating, weekly_score, monthly_score, weekly_period_key, monthly_period_key, updated_at) VALUES (?, 1000, 0, 0, ?, ?, ?)',
        )
        .run(params.id, weekKey, monthKey, now);

      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }

    return {
      id: params.id,
      email: params.email,
      username: params.username,
      avatarUrl,
    };
  }

  async findLocalUserByEmailOrUsername(identifier: string): Promise<AuthUserRecord | null> {
    const norm = identifier.trim().toLowerCase();
    const row = this.db
      .prepare(
        `
        SELECT p.id, lc.email, p.username, p.avatar_url, lc.password_hash
        FROM profiles p
        JOIN local_credentials lc ON lc.id = p.id
        WHERE LOWER(lc.email) = ? OR LOWER(p.username) = ?
        LIMIT 1
      `,
      )
      .get(norm, norm) as
      | {
          id: string;
          email: string;
          username: string;
          avatar_url: string;
          password_hash: string;
        }
      | undefined;

    if (!row) return null;
    return {
      id: row.id,
      email: row.email,
      username: row.username,
      avatarUrl: row.avatar_url,
      passwordHash: row.password_hash,
    };
  }

  async getPlayerSummary(playerId: string): Promise<PlayerSummary | null> {
    const row = this.db
      .prepare(
        `
        SELECT p.id, p.username, p.avatar_url, p.country_iso2, p.country_iso3, p.country_name, p.flag_url, p.is_guest,
               r.rating, s.wins, s.losses, s.draws
        FROM profiles p
        JOIN player_ratings r ON r.player_id = p.id
        JOIN player_stats s ON s.player_id = p.id
        WHERE p.id = ?
      `,
      )
      .get(playerId) as
      | {
          id: string;
          username: string;
          avatar_url: string;
          country_iso2: string | null;
          country_iso3: string | null;
          country_name: string | null;
          flag_url: string | null;
          is_guest: number;
          rating: number;
          wins: number;
          losses: number;
          draws: number;
        }
      | undefined;

    if (!row) return null;
    return {
      id: row.id,
      username: row.username,
      avatarUrl: row.avatar_url,
      countryIso2: row.country_iso2 ?? undefined,
      countryIso3: row.country_iso3 ?? undefined,
      countryName: row.country_name ?? undefined,
      flagUrl: row.flag_url ?? undefined,
      isGuest: Boolean(row.is_guest),
      rating: row.rating,
      tier: getEloTier(row.rating),
      wins: row.wins,
      losses: row.losses,
      draws: row.draws,
    };
  }

  async getPlayerProfile(identifier: {
    id?: string;
    username?: string;
  }): Promise<PlayerProfileData | null> {
    const whereClause = identifier.id ? 'p.id = ?' : 'LOWER(p.username) = LOWER(?)';
    const param = identifier.id ?? identifier.username ?? '';
    const row = this.db
      .prepare(
        `
        SELECT
          p.id, p.username, p.avatar_url, p.country_iso2, p.country_name, p.flag_url, p.is_guest, p.created_at,
          r.rating, r.weekly_score, r.monthly_score, r.weekly_period_key, r.monthly_period_key,
          s.wins, s.losses, s.draws, s.total_matches, s.highest_score,
          s.current_win_streak, s.best_win_streak,
          s.flag_roulette_matches, s.country_hangman_matches, s.border_battle_matches
        FROM profiles p
        JOIN player_ratings r ON r.player_id = p.id
        JOIN player_stats s ON s.player_id = p.id
        WHERE ${whereClause}
        LIMIT 1
      `,
      )
      .get(param) as
      | {
          id: string;
          username: string;
          avatar_url: string;
          country_iso2: string | null;
          country_name: string | null;
          flag_url: string | null;
          is_guest: number;
          created_at: string;
          rating: number;
          weekly_score: number;
          monthly_score: number;
          weekly_period_key: string;
          monthly_period_key: string;
          wins: number;
          losses: number;
          draws: number;
          total_matches: number;
          highest_score: number;
          current_win_streak: number;
          best_win_streak: number;
          flag_roulette_matches: number;
          country_hangman_matches: number;
          border_battle_matches: number;
        }
      | undefined;

    if (!row) return null;

    const globalRank = await this.getPlayerGlobalRank(row.id);
    const { weekKey, monthKey } = getUtcPeriodKeys();

    const modeCounts: Array<{ mode: GameMode; count: number }> = [
      { mode: 'FLAG_ROULETTE', count: row.flag_roulette_matches },
      { mode: 'COUNTRY_HANGMAN', count: row.country_hangman_matches },
      { mode: 'BORDER_BATTLE', count: row.border_battle_matches },
    ];
    modeCounts.sort((a, b) => b.count - a.count);
    const favoriteGameMode = modeCounts[0].count > 0 ? modeCounts[0].mode : null;

    const historyRows = this.db
      .prepare(
        `
        SELECT rating_after, delta, match_id, created_at
        FROM rating_history
        WHERE player_id = ?
        ORDER BY created_at DESC
        LIMIT 20
      `,
      )
      .all(row.id) as Array<{
      rating_after: number;
      delta: number;
      match_id: string | null;
      created_at: string;
    }>;

    const winPercentage =
      row.total_matches > 0 ? Math.round((row.wins / row.total_matches) * 1000) / 10 : 0;

    return {
      id: row.id,
      username: row.username,
      avatarUrl: row.avatar_url,
      countryIso2: row.country_iso2 ?? undefined,
      countryName: row.country_name ?? undefined,
      flagUrl: row.flag_url ?? undefined,
      isGuest: Boolean(row.is_guest),
      createdAt: row.created_at,
      rating: row.rating,
      tier: getEloTier(row.rating),
      globalRank,
      wins: row.wins,
      losses: row.losses,
      draws: row.draws,
      totalMatches: row.total_matches,
      winPercentage,
      highestScore: row.highest_score,
      currentWinStreak: row.current_win_streak,
      bestWinStreak: row.best_win_streak,
      favoriteGameMode,
      weeklyScore: row.weekly_period_key === weekKey ? row.weekly_score : 0,
      monthlyScore: row.monthly_period_key === monthKey ? row.monthly_score : 0,
      ratingHistory: historyRows.reverse().map((h) => ({
        rating: h.rating_after,
        delta: h.delta,
        matchId: h.match_id,
        recordedAt: h.created_at,
      })),
    };
  }

  async getUserSettings(playerId: string): Promise<UserSettingsRecord | null> {
    const row = this.db
      .prepare(
        'SELECT id, username, avatar_url, country_iso2, country_iso3, country_name, flag_url, preferred_region, sound_enabled, animations_enabled FROM profiles WHERE id = ?',
      )
      .get(playerId) as
      | {
          id: string;
          username: string;
          avatar_url: string;
          country_iso2: string | null;
          country_iso3: string | null;
          country_name: string | null;
          flag_url: string | null;
          preferred_region: string;
          sound_enabled: number;
          animations_enabled: number;
        }
      | undefined;
    if (!row) return null;
    return {
      id: row.id,
      username: row.username,
      avatarUrl: row.avatar_url,
      countryIso2: row.country_iso2 ?? undefined,
      countryIso3: row.country_iso3 ?? undefined,
      countryName: row.country_name ?? undefined,
      flagUrl: row.flag_url ?? undefined,
      preferredRegion: row.preferred_region,
      soundEnabled: Boolean(row.sound_enabled),
      animationsEnabled: Boolean(row.animations_enabled),
    };
  }

  async updateUserSettings(
    playerId: string,
    settings: UserSettingsInput,
  ): Promise<UserSettingsRecord | null> {
    const current = await this.getUserSettings(playerId);
    if (!current) return null;
    const now = new Date().toISOString();
    this.db
      .prepare(
        `
        UPDATE profiles
        SET avatar_url = ?, country_iso2 = ?, country_iso3 = ?, country_name = ?, flag_url = ?,
            preferred_region = ?, sound_enabled = ?, animations_enabled = ?, updated_at = ?
        WHERE id = ?
      `,
      )
      .run(
        settings.avatarUrl ?? current.avatarUrl,
        settings.countryIso2 ?? current.countryIso2 ?? null,
        settings.countryIso3 ?? current.countryIso3 ?? null,
        settings.countryName ?? current.countryName ?? null,
        settings.flagUrl ?? current.flagUrl ?? null,
        settings.preferredRegion ?? current.preferredRegion,
        (settings.soundEnabled ?? current.soundEnabled) ? 1 : 0,
        (settings.animationsEnabled ?? current.animationsEnabled) ? 1 : 0,
        now,
        playerId,
      );
    return this.getUserSettings(playerId);
  }

  async getUserEmoteDeck(playerId: string): Promise<UserEmoteDeckRecord | null> {
    const row = this.db
      .prepare('SELECT equipped_emotes, favorite_emotes, mute_emotes FROM profiles WHERE id = ?')
      .get(playerId) as
      | {
          equipped_emotes: string;
          favorite_emotes: string;
          mute_emotes: number;
        }
      | undefined;
    if (!row) return null;

    let equipped: string[] = [];
    let favorites: string[] = [];
    try {
      equipped = JSON.parse(row.equipped_emotes || '[]');
    } catch {
      equipped = [];
    }
    try {
      favorites = JSON.parse(row.favorite_emotes || '[]');
    } catch {
      favorites = [];
    }
    return {
      equippedEmotes: equipped.length === 8 ? equipped : [...DEFAULT_EQUIPPED_EMOTES],
      favoriteEmotes: Array.isArray(favorites) ? favorites : [],
      muteEmotes: Boolean(row.mute_emotes),
    };
  }

  async updateUserEmoteDeck(
    playerId: string,
    input: Partial<UserEmoteDeckRecord>,
  ): Promise<UserEmoteDeckRecord | null> {
    const current = await this.getUserEmoteDeck(playerId);
    if (!current) return null;
    const now = new Date().toISOString();
    this.db
      .prepare(
        `
        UPDATE profiles
        SET equipped_emotes = ?, favorite_emotes = ?, mute_emotes = ?, updated_at = ?
        WHERE id = ?
      `,
      )
      .run(
        JSON.stringify(input.equippedEmotes ?? current.equippedEmotes),
        JSON.stringify(input.favoriteEmotes ?? current.favoriteEmotes),
        (input.muteEmotes ?? current.muteEmotes) ? 1 : 0,
        now,
        playerId,
      );
    return this.getUserEmoteDeck(playerId);
  }

  async createMatch(input: CreateMatchInput): Promise<void> {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `
        INSERT INTO matches (id, mode, state, player1_id, player2_id, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `,
      )
      .run(input.id, input.mode, input.state, input.player1Id, input.player2Id, now);
  }

  async updateMatchState(
    matchId: string,
    state: MatchState,
    extra?: { startedAt?: string; completedAt?: string; abandonmentReason?: string },
  ): Promise<void> {
    this.db
      .prepare(
        `
        UPDATE matches
        SET state = ?,
            started_at = COALESCE(?, started_at),
            completed_at = COALESCE(?, completed_at),
            abandonment_reason = COALESCE(?, abandonment_reason)
        WHERE id = ?
      `,
      )
      .run(
        state,
        extra?.startedAt ?? null,
        extra?.completedAt ?? null,
        extra?.abandonmentReason ?? null,
        matchId,
      );
  }

  async createMatchRound(input: CreateRoundInput): Promise<void> {
    this.db
      .prepare(
        `
        INSERT OR IGNORE INTO match_rounds (
          id, match_id, round_number, country_iso3, choices_json, started_at, ends_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `,
      )
      .run(
        input.id,
        input.matchId,
        input.roundNumber,
        input.countryIso3,
        input.choicesJson ? JSON.stringify(input.choicesJson) : null,
        input.startedAt,
        input.endsAt,
      );
  }

  async completeMatchRound(roundId: string, completedAt: string): Promise<void> {
    this.db
      .prepare('UPDATE match_rounds SET completed_at = ? WHERE id = ?')
      .run(completedAt, roundId);
  }

  async savePlayerAnswer(input: SaveAnswerInput): Promise<void> {
    this.db
      .prepare(
        `
        INSERT OR IGNORE INTO player_answers (
          id, match_id, round_id, player_id, submitted_answer, is_correct,
          points_awarded, base_points, first_bonus, speed_bonus, response_time_ms, received_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      )
      .run(
        input.id,
        input.matchId,
        input.roundId,
        input.playerId,
        input.submittedAnswer,
        input.isCorrect ? 1 : 0,
        input.pointsAwarded,
        input.basePoints,
        input.firstBonus,
        input.speedBonus,
        input.responseTimeMs,
        input.receivedAt,
      );
  }

  async finalizeMatchTransactional(input: FinalizeMatchInput): Promise<boolean> {
    const now = new Date().toISOString();
    const { weekKey, monthKey } = getUtcPeriodKeys();

    this.db.exec('BEGIN IMMEDIATE;');
    try {
      const match = this.db
        .prepare(
          'SELECT id, mode, player1_id, player2_id, rating_applied FROM matches WHERE id = ?',
        )
        .get(input.matchId) as
        | {
            id: string;
            mode: GameMode;
            player1_id: string;
            player2_id: string;
            rating_applied: number;
          }
        | undefined;

      if (!match) {
        throw new Error(`Match ${input.matchId} not found`);
      }
      if (match.rating_applied === 1) {
        this.db.exec('ROLLBACK;');
        return false;
      }

      this.db
        .prepare(
          `
          UPDATE matches
          SET state = ?, player1_score = ?, player2_score = ?,
              winner_id = ?, is_draw = ?, abandonment_reason = ?,
              rating_applied = 1, completed_at = ?
          WHERE id = ?
        `,
        )
        .run(
          input.finalState,
          input.player1Score,
          input.player2Score,
          input.winnerId,
          input.isDraw ? 1 : 0,
          input.abandonmentReason,
          now,
          input.matchId,
        );

      const p1Row = this.db
        .prepare(
          'SELECT rating, weekly_score, monthly_score, weekly_period_key, monthly_period_key FROM player_ratings WHERE player_id = ?',
        )
        .get(match.player1_id) as {
        rating: number;
        weekly_score: number;
        monthly_score: number;
        weekly_period_key: string;
        monthly_period_key: string;
      };

      const p2Row = this.db
        .prepare(
          'SELECT rating, weekly_score, monthly_score, weekly_period_key, monthly_period_key FROM player_ratings WHERE player_id = ?',
        )
        .get(match.player2_id) as {
        rating: number;
        weekly_score: number;
        monthly_score: number;
        weekly_period_key: string;
        monthly_period_key: string;
      };

      this.db
        .prepare(
          `
          UPDATE player_ratings
          SET rating = ?, weekly_score = ?, monthly_score = ?,
              weekly_period_key = ?, monthly_period_key = ?, updated_at = ?
          WHERE player_id = ?
        `,
        )
        .run(
          input.player1RatingAfter,
          (p1Row.weekly_period_key === weekKey ? p1Row.weekly_score : 0) + input.player1Score,
          (p1Row.monthly_period_key === monthKey ? p1Row.monthly_score : 0) + input.player1Score,
          weekKey,
          monthKey,
          now,
          match.player1_id,
        );

      this.db
        .prepare(
          `
          UPDATE player_ratings
          SET rating = ?, weekly_score = ?, monthly_score = ?,
              weekly_period_key = ?, monthly_period_key = ?, updated_at = ?
          WHERE player_id = ?
        `,
        )
        .run(
          input.player2RatingAfter,
          (p2Row.weekly_period_key === weekKey ? p2Row.weekly_score : 0) + input.player2Score,
          (p2Row.monthly_period_key === monthKey ? p2Row.monthly_score : 0) + input.player2Score,
          weekKey,
          monthKey,
          now,
          match.player2_id,
        );

      const insertHist = this.db.prepare(`
        INSERT INTO rating_history (id, player_id, match_id, rating_before, rating_after, delta, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      insertHist.run(
        crypto.randomUUID(),
        match.player1_id,
        input.matchId,
        p1Row.rating,
        input.player1RatingAfter,
        input.player1Delta,
        now,
      );
      insertHist.run(
        crypto.randomUUID(),
        match.player2_id,
        input.matchId,
        p2Row.rating,
        input.player2RatingAfter,
        input.player2Delta,
        now,
      );

      this.updatePlayerStatsInTx(
        match.player1_id,
        match.mode,
        input.player1Score,
        input.winnerId,
        input.isDraw,
        now,
      );
      this.updatePlayerStatsInTx(
        match.player2_id,
        match.mode,
        input.player2Score,
        input.winnerId,
        input.isDraw,
        now,
      );

      this.db.exec('COMMIT;');
      return true;
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  private updatePlayerStatsInTx(
    playerId: string,
    mode: GameMode,
    score: number,
    winnerId: string | null,
    isDraw: boolean,
    now: string,
  ): void {
    const won = !isDraw && winnerId === playerId;
    const lost = !isDraw && winnerId !== null && winnerId !== playerId;
    const cur = this.db
      .prepare(
        'SELECT current_win_streak, best_win_streak, highest_score FROM player_stats WHERE player_id = ?',
      )
      .get(playerId) as {
      current_win_streak: number;
      best_win_streak: number;
      highest_score: number;
    };

    const nextStreak = won ? cur.current_win_streak + 1 : 0;
    const nextBest = Math.max(cur.best_win_streak, nextStreak);
    const nextHigh = Math.max(cur.highest_score, score);

    this.db
      .prepare(
        `
        UPDATE player_stats
        SET total_matches = total_matches + 1,
            wins = wins + ?,
            losses = losses + ?,
            draws = draws + ?,
            highest_score = ?,
            current_win_streak = ?,
            best_win_streak = ?,
            flag_roulette_matches = flag_roulette_matches + ?,
            country_hangman_matches = country_hangman_matches + ?,
            border_battle_matches = border_battle_matches + ?,
            updated_at = ?
        WHERE player_id = ?
      `,
      )
      .run(
        won ? 1 : 0,
        lost ? 1 : 0,
        isDraw ? 1 : 0,
        nextHigh,
        nextStreak,
        nextBest,
        mode === 'FLAG_ROULETTE' ? 1 : 0,
        mode === 'COUNTRY_HANGMAN' ? 1 : 0,
        mode === 'BORDER_BATTLE' ? 1 : 0,
        now,
        playerId,
      );
  }

  async getMatchHistory(playerId: string, limit = 25): Promise<MatchHistorySummary[]> {
    const rows = this.db
      .prepare(
        `
        SELECT
          m.id, m.mode, m.state, m.player1_id, m.player2_id,
          m.player1_score, m.player2_score, m.winner_id, m.is_draw,
          COALESCE(m.completed_at, m.created_at) AS played_at,
          p1.username AS p1_name, p1.avatar_url AS p1_avatar, r1.rating AS p1_rating,
          p2.username AS p2_name, p2.avatar_url AS p2_avatar, r2.rating AS p2_rating,
          COALESCE(rh.delta, 0) AS rating_delta
        FROM matches m
        JOIN profiles p1 ON p1.id = m.player1_id
        JOIN player_ratings r1 ON r1.player_id = p1.id
        JOIN profiles p2 ON p2.id = m.player2_id
        JOIN player_ratings r2 ON r2.player_id = p2.id
        LEFT JOIN rating_history rh ON rh.match_id = m.id AND rh.player_id = ?
        WHERE (m.player1_id = ? OR m.player2_id = ?)
          AND m.state IN ('MATCH_COMPLETED', 'ABANDONED')
        ORDER BY COALESCE(m.completed_at, m.created_at) DESC
        LIMIT ?
      `,
      )
      .all(playerId, playerId, playerId, limit) as Array<{
      id: string;
      mode: GameMode;
      state: MatchState;
      player1_id: string;
      player2_id: string;
      player1_score: number;
      player2_score: number;
      winner_id: string | null;
      is_draw: number;
      played_at: string;
      p1_name: string;
      p1_avatar: string;
      p1_rating: number;
      p2_name: string;
      p2_avatar: string;
      p2_rating: number;
      rating_delta: number;
    }>;

    const answerCounts = this.db.prepare(`
      SELECT COUNT(*) FILTER (WHERE a.player_id = ? AND a.is_correct) AS my_correct,
             COUNT(*) FILTER (WHERE a.player_id <> ? AND a.is_correct) AS opponent_correct,
             COUNT(*) FILTER (WHERE a.player_id = ?) AS rounds_played
      FROM match_rounds mr JOIN player_answers a ON a.round_id = mr.id
      WHERE mr.match_id = ?
    `);
    return rows.map((r) => {
      const isP1 = r.player1_id === playerId;
      const myScore = isP1 ? r.player1_score : r.player2_score;
      const oppScore = isP1 ? r.player2_score : r.player1_score;
      const opp = isP1
        ? { id: r.player2_id, username: r.p2_name, avatarUrl: r.p2_avatar, rating: r.p2_rating }
        : { id: r.player1_id, username: r.p1_name, avatarUrl: r.p1_avatar, rating: r.p1_rating };

      const counts = answerCounts.get(playerId, playerId, playerId, r.id) as {
        my_correct: number;
        opponent_correct: number;
        rounds_played: number;
      };

      let outcome: 'WIN' | 'LOSS' | 'DRAW' | 'ABANDONED' = 'LOSS';
      if (r.is_draw === 1) outcome = 'DRAW';
      else if (r.winner_id === playerId) outcome = 'WIN';
      else if (r.state === 'ABANDONED' && r.winner_id === null) outcome = 'ABANDONED';

      return {
        matchId: r.id,
        mode: r.mode,
        state: r.state,
        playedAt: r.played_at,
        opponent: opp,
        myScore,
        opponentScore: oppScore,
        myCorrect: counts.my_correct,
        opponentCorrect: counts.opponent_correct,
        outcome,
        ratingDelta: r.rating_delta,
        accuracyPercent: Math.round((counts.my_correct / Math.max(1, counts.rounds_played)) * 100),
      };
    });
  }

  async getMatchDetail(
    matchId: string,
    requesterId: string | null,
  ): Promise<MatchDetailRecord | null> {
    const m = this.db.prepare('SELECT * FROM matches WHERE id = ?').get(matchId) as
      | {
          id: string;
          mode: GameMode;
          state: MatchState;
          player1_id: string;
          player2_id: string;
          player1_score: number;
          player2_score: number;
          winner_id: string | null;
          is_draw: number;
          abandonment_reason: string | null;
          started_at: string | null;
          completed_at: string | null;
        }
      | undefined;

    if (!m) return null;

    const isFinished = m.state === 'MATCH_COMPLETED' || m.state === 'ABANDONED';
    const isParticipant =
      requesterId !== null && (requesterId === m.player1_id || requesterId === m.player2_id);

    if (!isFinished && !isParticipant) {
      return null;
    }

    const p1 = await this.getPlayerSummary(m.player1_id);
    const p2 = await this.getPlayerSummary(m.player2_id);
    if (!p1 || !p2) return null;

    const roundRows = this.db
      .prepare('SELECT * FROM match_rounds WHERE match_id = ? ORDER BY round_number ASC')
      .all(matchId) as Array<{
      id: string;
      round_number: number;
      country_iso3: string;
      completed_at: string | null;
    }>;

    const rounds = roundRows.map((rr) => {
      const roundDone = rr.completed_at !== null || isFinished;
      const ansRows = roundDone
        ? (this.db.prepare('SELECT * FROM player_answers WHERE round_id = ?').all(rr.id) as Array<{
            player_id: string;
            submitted_answer: string | null;
            is_correct: number;
            points_awarded: number;
            base_points: number;
            first_bonus: number;
            speed_bonus: number;
            response_time_ms: number | null;
          }>)
        : [];

      return {
        roundNumber: rr.round_number,
        // Never leak active round country before completion
        countryIso3: roundDone ? rr.country_iso3 : null,
        completedAt: rr.completed_at,
        answers: ansRows.map((a) => ({
          playerId: a.player_id,
          submittedAnswer: a.submitted_answer,
          isCorrect: a.is_correct === 1,
          pointsAwarded: a.points_awarded,
          basePoints: a.base_points,
          firstBonus: a.first_bonus,
          speedBonus: a.speed_bonus,
          responseTimeMs: a.response_time_ms,
        })),
      };
    });

    const changes = this.db
      .prepare('SELECT player_id,rating_before,rating_after FROM rating_history WHERE match_id=?')
      .all(matchId) as Array<{ player_id: string; rating_before: number; rating_after: number }>;
    return {
      ratings: Object.fromEntries(
        changes.map((row) => [
          row.player_id,
          { before: row.rating_before, after: row.rating_after },
        ]),
      ),
      matchId: m.id,
      mode: m.mode,
      state: m.state,
      player1: p1,
      player2: p2,
      player1Score: m.player1_score,
      player2Score: m.player2_score,
      winnerId: m.winner_id,
      isDraw: m.is_draw === 1,
      abandonmentReason: m.abandonment_reason,
      startedAt: m.started_at,
      completedAt: m.completed_at,
      rounds,
    };
  }

  async getLeaderboard(params: {
    period: 'global' | 'weekly' | 'monthly' | 'friends';
    viewerId?: string;
    limit?: number;
  }): Promise<LeaderboardEntry[]> {
    const limit = params.limit ?? 50;
    const { weekKey, monthKey } = getUtcPeriodKeys();

    if (params.period === 'friends') {
      if (!params.viewerId) return [];
      const rows = this.db
        .prepare(
          `
          SELECT p.id, p.username, p.avatar_url, p.flag_url, p.country_name, r.rating, s.wins, s.losses, s.draws, s.total_matches
          FROM profiles p
          JOIN player_ratings r ON r.player_id = p.id
          JOIN player_stats s ON s.player_id = p.id
          WHERE p.id = ?
             OR p.id IN (
               SELECT CASE WHEN requester_id = ? THEN addressee_id ELSE requester_id END
               FROM friendships
               WHERE status = 'accepted' AND (requester_id = ? OR addressee_id = ?)
             )
          ORDER BY r.rating DESC, s.wins DESC, p.username ASC
          LIMIT ?
        `,
        )
        .all(params.viewerId, params.viewerId, params.viewerId, params.viewerId, limit) as Array<{
        id: string;
        username: string;
        avatar_url: string;
        flag_url: string | null;
        country_name: string | null;
        rating: number;
        wins: number;
        losses: number;
        draws: number;
        total_matches: number;
      }>;

      return rows.map((row, idx) => ({
        rank: idx + 1,
        playerId: row.id,
        username: row.username,
        avatarUrl: row.avatar_url,
        flagUrl: row.flag_url ?? undefined,
        countryName: row.country_name ?? undefined,
        rating: row.rating,
        tier: getEloTier(row.rating),
        wins: row.wins,
        losses: row.losses,
        draws: row.draws,
        totalMatches: row.total_matches,
        winRate: row.total_matches > 0 ? Math.round((row.wins / row.total_matches) * 1000) / 10 : 0,
      }));
    }

    if (params.period === 'weekly' || params.period === 'monthly') {
      const col = params.period === 'weekly' ? 'weekly_score' : 'monthly_score';
      const keyCol = params.period === 'weekly' ? 'weekly_period_key' : 'monthly_period_key';
      const keyVal = params.period === 'weekly' ? weekKey : monthKey;

      const rows = this.db
        .prepare(
          `
          SELECT
            p.id, p.username, p.avatar_url, p.flag_url, p.country_name, r.rating,
            CASE WHEN r.${keyCol} = ? THEN r.${col} ELSE 0 END AS period_score,
            s.wins, s.losses, s.draws, s.total_matches
          FROM profiles p
          JOIN player_ratings r ON r.player_id = p.id
          JOIN player_stats s ON s.player_id = p.id
          ORDER BY period_score DESC, r.rating DESC, p.username ASC
          LIMIT ?
        `,
        )
        .all(keyVal, limit) as Array<{
        id: string;
        username: string;
        avatar_url: string;
        flag_url: string | null;
        country_name: string | null;
        rating: number;
        period_score: number;
        wins: number;
        losses: number;
        draws: number;
        total_matches: number;
      }>;

      return rows.map((row, idx) => ({
        rank: idx + 1,
        playerId: row.id,
        username: row.username,
        avatarUrl: row.avatar_url,
        flagUrl: row.flag_url ?? undefined,
        countryName: row.country_name ?? undefined,
        rating: row.rating,
        tier: getEloTier(row.rating),
        wins: row.wins,
        losses: row.losses,
        draws: row.draws,
        totalMatches: row.total_matches,
        winRate: row.total_matches > 0 ? Math.round((row.wins / row.total_matches) * 1000) / 10 : 0,
        periodScore: row.period_score,
      }));
    }

    const rows = this.db
      .prepare(
        `
        SELECT p.id, p.username, p.avatar_url, p.flag_url, p.country_name, r.rating, s.wins, s.losses, s.draws, s.total_matches
        FROM profiles p
        JOIN player_ratings r ON r.player_id = p.id
        JOIN player_stats s ON s.player_id = p.id
        ORDER BY r.rating DESC, s.wins DESC, p.username ASC
        LIMIT ?
      `,
      )
      .all(limit) as Array<{
      id: string;
      username: string;
      avatar_url: string;
      flag_url: string | null;
      country_name: string | null;
      rating: number;
      wins: number;
      losses: number;
      draws: number;
      total_matches: number;
    }>;

    return rows.map((row, idx) => ({
      rank: idx + 1,
      playerId: row.id,
      username: row.username,
      avatarUrl: row.avatar_url,
      flagUrl: row.flag_url ?? undefined,
      countryName: row.country_name ?? undefined,
      rating: row.rating,
      tier: getEloTier(row.rating),
      wins: row.wins,
      losses: row.losses,
      draws: row.draws,
      totalMatches: row.total_matches,
      winRate: row.total_matches > 0 ? Math.round((row.wins / row.total_matches) * 1000) / 10 : 0,
    }));
  }

  async getCountryRankings(limit = 30): Promise<CountryRankingEntry[]> {
    const safeLimit = Math.min(100, Math.max(1, Math.trunc(limit)));
    const rows = this.db
      .prepare(
        `
        SELECT
          COALESCE(UPPER(p.country_iso2), UPPER(p.country_iso3), LOWER(p.country_name)) AS country_key,
          MAX(p.country_iso2) AS country_iso2,
          MAX(p.country_iso3) AS country_iso3,
          MAX(p.country_name) AS country_name,
          MAX(p.flag_url) AS flag_url,
          COUNT(*) AS player_count,
          ROUND(AVG(r.rating), 0) AS avg_rating,
          MAX(r.rating) AS top_rating,
          COALESCE(SUM(s.wins), 0) AS total_wins,
          COALESCE(SUM(s.total_matches), 0) AS total_matches,
          COALESCE(SUM(ans.correct_answers), 0) AS correct_answers,
          COALESCE(SUM(ans.total_answers), 0) AS total_answers
        FROM profiles p
        JOIN player_ratings r ON r.player_id = p.id
        JOIN player_stats s ON s.player_id = p.id
        LEFT JOIN (
          SELECT
            player_id,
            COUNT(*) AS total_answers,
            SUM(CASE WHEN is_correct = 1 THEN 1 ELSE 0 END) AS correct_answers
          FROM player_answers
          GROUP BY player_id
        ) ans ON ans.player_id = p.id
        WHERE p.country_name IS NOT NULL AND TRIM(p.country_name) <> ''
        GROUP BY country_key
        ORDER BY avg_rating DESC, total_wins DESC, player_count DESC, country_name ASC
        LIMIT ?
      `,
      )
      .all(safeLimit) as Array<{
      country_key: string;
      country_iso2: string | null;
      country_iso3: string | null;
      country_name: string;
      flag_url: string | null;
      player_count: number;
      avg_rating: number;
      top_rating: number;
      total_wins: number;
      total_matches: number;
      correct_answers: number;
      total_answers: number;
    }>;

    return rows.map((row, idx) => {
      const iso2 = (row.country_iso2 ?? row.country_key.slice(0, 2)).toLowerCase();
      return {
        rank: idx + 1,
        countryIso2: iso2,
        countryIso3: row.country_iso3 ?? undefined,
        countryName: row.country_name,
        flagUrl: row.flag_url || `/flags/${iso2}.svg`,
        playerCount: Number(row.player_count) || 0,
        avgRating: Math.round(Number(row.avg_rating) || 1000),
        topRating: Number(row.top_rating) || 1000,
        totalWins: Number(row.total_wins) || 0,
        totalMatches: Number(row.total_matches) || 0,
        winRate:
          row.total_matches > 0
            ? Math.round((row.total_wins / row.total_matches) * 1000) / 10
            : 0,
        accuracyRate:
          row.total_answers > 0
            ? Math.round((row.correct_answers / row.total_answers) * 1000) / 10
            : 0,
      };
    });
  }

  async getPlayerGlobalRank(playerId: string): Promise<number | null> {
    const row = this.db
      .prepare(
        `
        SELECT 1 + COUNT(*) AS rank
        FROM player_ratings r1
        JOIN player_ratings r2 ON r2.player_id = ?
        WHERE r1.rating > r2.rating
      `,
      )
      .get(playerId) as { rank: number } | undefined;
    return row?.rank ?? null;
  }

  async listFriendships(playerId: string): Promise<FriendshipRecord[]> {
    const rows = this.db
      .prepare(
        `
        SELECT
          f.id, f.requester_id, f.addressee_id, f.status, f.created_at,
          p.id AS friend_id, p.username AS friend_username, p.avatar_url AS friend_avatar,
          r.rating AS friend_rating
        FROM friendships f
        JOIN profiles p ON p.id = CASE WHEN f.requester_id = ? THEN f.addressee_id ELSE f.requester_id END
        JOIN player_ratings r ON r.player_id = p.id
        WHERE f.requester_id = ? OR f.addressee_id = ?
        ORDER BY f.updated_at DESC
      `,
      )
      .all(playerId, playerId, playerId) as Array<{
      id: string;
      requester_id: string;
      addressee_id: string;
      status: 'pending' | 'accepted' | 'blocked';
      created_at: string;
      friend_id: string;
      friend_username: string;
      friend_avatar: string;
      friend_rating: number;
    }>;

    return rows.map((r) => ({
      id: r.id,
      requesterId: r.requester_id,
      addresseeId: r.addressee_id,
      status: r.status,
      friendId: r.friend_id,
      friendUsername: r.friend_username,
      friendAvatarUrl: r.friend_avatar,
      friendRating: r.friend_rating,
      direction: r.requester_id === playerId ? 'outgoing' : 'incoming',
      createdAt: r.created_at,
    }));
  }

  async sendFriendRequest(
    requesterId: string,
    targetUsername: string,
  ): Promise<{ ok: boolean; error?: string }> {
    const target = this.db
      .prepare('SELECT id FROM profiles WHERE LOWER(username) = LOWER(?)')
      .get(targetUsername.trim()) as { id: string } | undefined;

    if (!target) return { ok: false, error: 'Player username not found' };
    if (target.id === requesterId) return { ok: false, error: 'Cannot add yourself as a friend' };

    const existing = this.db
      .prepare(
        `
        SELECT id, status FROM friendships
        WHERE (requester_id = ? AND addressee_id = ?)
           OR (requester_id = ? AND addressee_id = ?)
      `,
      )
      .get(requesterId, target.id, target.id, requesterId) as
      { id: string; status: string } | undefined;

    if (existing) {
      return {
        ok: false,
        error:
          existing.status === 'accepted' ? 'Already friends' : 'Friend request already pending',
      };
    }

    const now = new Date().toISOString();
    this.db
      .prepare(
        `
        INSERT INTO friendships (id, requester_id, addressee_id, status, created_at, updated_at)
        VALUES (?, ?, ?, 'pending', ?, ?)
      `,
      )
      .run(crypto.randomUUID(), requesterId, target.id, now, now);

    return { ok: true };
  }

  async respondFriendRequest(
    playerId: string,
    friendshipId: string,
    action: 'accept' | 'decline' | 'remove',
  ): Promise<{ ok: boolean; error?: string }> {
    const row = this.db.prepare('SELECT * FROM friendships WHERE id = ?').get(friendshipId) as
      { id: string; requester_id: string; addressee_id: string; status: string } | undefined;

    if (!row) return { ok: false, error: 'Friendship record not found' };
    if (row.requester_id !== playerId && row.addressee_id !== playerId) {
      return { ok: false, error: 'Not authorized to modify this friendship' };
    }

    if (action === 'accept') {
      if (row.addressee_id !== playerId) {
        return { ok: false, error: 'Only the recipient can accept a friend request' };
      }
      this.db
        .prepare("UPDATE friendships SET status = 'accepted', updated_at = ? WHERE id = ?")
        .run(new Date().toISOString(), friendshipId);
      return { ok: true };
    }

    this.db.prepare('DELETE FROM friendships WHERE id = ?').run(friendshipId);
    return { ok: true };
  }

  async getOrCreateDailyChallenge(input: DailyChallengeRecord): Promise<DailyChallengeRecord> {
    const existing = this.db
      .prepare('SELECT * FROM daily_challenges WHERE challenge_date = ?')
      .get(input.challengeDate) as
      | {
          id: string;
          challenge_date: string;
          mode: GameMode;
          country_iso3: string;
          choices_json: string | null;
        }
      | undefined;

    if (existing) {
      return {
        id: existing.id,
        challengeDate: existing.challenge_date,
        mode: existing.mode,
        countryIso3: existing.country_iso3,
        choicesJson: existing.choices_json ? JSON.parse(existing.choices_json) : null,
      };
    }

    this.db
      .prepare(
        `
        INSERT OR IGNORE INTO daily_challenges (id, challenge_date, mode, country_iso3, choices_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `,
      )
      .run(
        input.id,
        input.challengeDate,
        input.mode,
        input.countryIso3,
        input.choicesJson ? JSON.stringify(input.choicesJson) : null,
        new Date().toISOString(),
      );

    return this.getOrCreateDailyChallenge(input);
  }

  async getDailyAttempt(challengeId: string, playerId: string): Promise<DailyAttemptRecord | null> {
    const row = this.db
      .prepare(
        `
        SELECT * FROM daily_challenge_attempts
        WHERE daily_challenge_id = ? AND player_id = ?
      `,
      )
      .get(challengeId, playerId) as
      | {
          id: string;
          daily_challenge_id: string;
          player_id: string;
          submitted_answer: string | null;
          is_correct: number;
          score: number;
          response_time_ms: number;
          completed_at: string;
        }
      | undefined;

    if (!row) return null;
    return {
      id: row.id,
      dailyChallengeId: row.daily_challenge_id,
      playerId: row.player_id,
      submittedAnswer: row.submitted_answer,
      isCorrect: row.is_correct === 1,
      score: row.score,
      responseTimeMs: row.response_time_ms,
      completedAt: row.completed_at,
    };
  }

  async saveDailyAttempt(attempt: DailyAttemptRecord): Promise<void> {
    this.db
      .prepare(
        `
        INSERT INTO daily_challenge_attempts (
          id, daily_challenge_id, player_id, submitted_answer, is_correct, score, response_time_ms, completed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `,
      )
      .run(
        attempt.id,
        attempt.dailyChallengeId,
        attempt.playerId,
        attempt.submittedAnswer,
        attempt.isCorrect ? 1 : 0,
        attempt.score,
        attempt.responseTimeMs,
        attempt.completedAt,
      );
  }

  async getDailyLeaderboard(challengeId: string, limit = 25): Promise<DailyAttemptRecord[]> {
    const rows = this.db
      .prepare(
        `
        SELECT a.*, p.username, p.avatar_url
        FROM daily_challenge_attempts a
        JOIN profiles p ON p.id = a.player_id
        WHERE a.daily_challenge_id = ?
        ORDER BY a.score DESC, a.response_time_ms ASC
        LIMIT ?
      `,
      )
      .all(challengeId, limit) as Array<{
      id: string;
      daily_challenge_id: string;
      player_id: string;
      username: string;
      avatar_url: string;
      submitted_answer: string | null;
      is_correct: number;
      score: number;
      response_time_ms: number;
      completed_at: string;
    }>;

    return rows.map((r) => ({
      id: r.id,
      dailyChallengeId: r.daily_challenge_id,
      playerId: r.player_id,
      username: r.username,
      avatarUrl: r.avatar_url,
      submittedAnswer: r.submitted_answer,
      isCorrect: r.is_correct === 1,
      score: r.score,
      responseTimeMs: r.response_time_ms,
      completedAt: r.completed_at,
    }));
  }

  async saveAiMatchResult(input: {
    id: string;
    humanPlayerId: string;
    botId: string;
    botUsername: string;
    botAvatarUrl: string;
    botCountryIso3: string;
    botCountryName: string;
    botFlagUrl: string;
    botDifficulty: BotDifficulty;
    botPersonality: BotPersonality;
    mode: GameMode;
    state: 'MATCH_COMPLETED' | 'ABANDONED';
    humanScore: number;
    botScore: number;
    winnerType: 'human' | 'bot' | 'draw' | 'abandoned';
    humanAccuracy: number;
    botAccuracy: number;
    rounds: AiMatchSummary['rounds'];
    startedAt: string | null;
    completedAt: string;
  }): Promise<void> {
    const now = new Date().toISOString();
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      this.db
        .prepare(
          `
          INSERT OR IGNORE INTO ai_matches (
            id, human_player_id, bot_id, bot_username, bot_avatar_url,
            bot_country_iso3, bot_country_name, bot_flag_url, bot_difficulty,
            bot_personality, mode, state, human_score, bot_score, winner_type,
            human_accuracy, bot_accuracy, rounds_json, started_at, completed_at, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
        )
        .run(
          input.id,
          input.humanPlayerId,
          input.botId,
          input.botUsername,
          input.botAvatarUrl,
          input.botCountryIso3,
          input.botCountryName,
          input.botFlagUrl,
          input.botDifficulty,
          input.botPersonality,
          input.mode,
          input.state,
          input.humanScore,
          input.botScore,
          input.winnerType,
          input.humanAccuracy,
          input.botAccuracy,
          JSON.stringify(input.rounds),
          input.startedAt,
          input.completedAt,
          now,
        );

      this.db
        .prepare(
          `
          INSERT INTO ai_player_stats (player_id, matches_played, wins, losses, draws, highest_score, updated_at)
          VALUES (?, 1, ?, ?, ?, ?, ?)
          ON CONFLICT(player_id) DO UPDATE SET
            matches_played = matches_played + 1,
            wins = wins + excluded.wins,
            losses = losses + excluded.losses,
            draws = draws + excluded.draws,
            highest_score = MAX(highest_score, excluded.highest_score),
            updated_at = excluded.updated_at
        `,
        )
        .run(
          input.humanPlayerId,
          input.winnerType === 'human' ? 1 : 0,
          input.winnerType === 'bot' ? 1 : 0,
          input.winnerType === 'draw' ? 1 : 0,
          input.humanScore,
          now,
        );

      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }

  async getAiMatchHistory(playerId: string, limit = 30): Promise<AiMatchSummary[]> {
    const rows = this.db
      .prepare(
        `
        SELECT * FROM ai_matches
        WHERE human_player_id = ?
        ORDER BY completed_at DESC
        LIMIT ?
      `,
      )
      .all(playerId, limit) as Array<{
      id: string;
      human_player_id: string;
      bot_id: string;
      bot_username: string;
      bot_avatar_url: string;
      bot_country_iso3: string;
      bot_country_name: string;
      bot_flag_url: string;
      bot_difficulty: BotDifficulty;
      bot_personality: BotPersonality;
      mode: GameMode;
      state: 'MATCH_COMPLETED' | 'ABANDONED';
      human_score: number;
      bot_score: number;
      winner_type: 'human' | 'bot' | 'draw' | 'abandoned';
      human_accuracy: number;
      bot_accuracy: number;
      rounds_json: string;
      completed_at: string;
    }>;

    return rows.map((r) => ({
      id: r.id,
      humanPlayerId: r.human_player_id,
      botId: r.bot_id,
      botUsername: r.bot_username,
      botAvatarUrl: r.bot_avatar_url,
      botCountryIso3: r.bot_country_iso3,
      botCountryName: r.bot_country_name,
      botFlagUrl: r.bot_flag_url,
      botDifficulty: r.bot_difficulty,
      botPersonality: r.bot_personality,
      mode: r.mode,
      state: r.state,
      humanScore: r.human_score,
      botScore: r.bot_score,
      winnerType: r.winner_type,
      humanAccuracy: r.human_accuracy,
      botAccuracy: r.bot_accuracy,
      rounds: JSON.parse(r.rounds_json || '[]'),
      playedAt: r.completed_at,
    }));
  }

  async getAiPlayerStats(playerId: string): Promise<AiPlayerStats> {
    const row = this.db
      .prepare('SELECT * FROM ai_player_stats WHERE player_id = ?')
      .get(playerId) as
      | {
          player_id: string;
          matches_played: number;
          wins: number;
          losses: number;
          draws: number;
          highest_score: number;
        }
      | undefined;

    if (!row) {
      return {
        playerId,
        matchesPlayed: 0,
        wins: 0,
        losses: 0,
        draws: 0,
        highestScore: 0,
      };
    }

    return {
      playerId: row.player_id,
      matchesPlayed: row.matches_played,
      wins: row.wins,
      losses: row.losses,
      draws: row.draws,
      highestScore: row.highest_score,
    };
  }

  async getPlayerCount(): Promise<number> {
    const row = this.db.prepare('SELECT COUNT(*) AS cnt FROM profiles').get() as { cnt: number };
    return row?.cnt ?? 0;
  }

  async applyDisguisedOnlineMatchStats(input: {
    humanPlayerId: string;
    mode: GameMode;
    humanScore: number;
    didWin: boolean;
    isDraw: boolean;
    ratingAfter: number;
    ratingDelta: number;
  }): Promise<void> {
    const now = new Date().toISOString();
    const { weekKey, monthKey } = getUtcPeriodKeys();
    this.db.exec('BEGIN IMMEDIATE;');
    try {
      const rRow = this.db
        .prepare(
          'SELECT rating, weekly_score, monthly_score, weekly_period_key, monthly_period_key FROM player_ratings WHERE player_id = ?',
        )
        .get(input.humanPlayerId) as
        | {
            rating: number;
            weekly_score: number;
            monthly_score: number;
            weekly_period_key: string;
            monthly_period_key: string;
          }
        | undefined;

      if (rRow) {
        this.db
          .prepare(
            `
            UPDATE player_ratings
            SET rating = ?, weekly_score = ?, monthly_score = ?,
                weekly_period_key = ?, monthly_period_key = ?, updated_at = ?
            WHERE player_id = ?
          `,
          )
          .run(
            input.ratingAfter,
            (rRow.weekly_period_key === weekKey ? rRow.weekly_score : 0) + input.humanScore,
            (rRow.monthly_period_key === monthKey ? rRow.monthly_score : 0) + input.humanScore,
            weekKey,
            monthKey,
            now,
            input.humanPlayerId,
          );

        this.db
          .prepare(
            'INSERT INTO rating_history (id, player_id, match_id, rating_before, rating_after, delta, created_at) VALUES (?, ?, NULL, ?, ?, ?, ?)',
          )
          .run(
            crypto.randomUUID(),
            input.humanPlayerId,
            rRow.rating,
            input.ratingAfter,
            input.ratingDelta,
            now,
          );

        const winnerId = input.isDraw
          ? null
          : input.didWin
            ? input.humanPlayerId
            : '__bot_opponent__';
        this.updatePlayerStatsInTx(
          input.humanPlayerId,
          input.mode,
          input.humanScore,
          winnerId,
          input.isDraw,
          now,
        );
      }
      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }
}
