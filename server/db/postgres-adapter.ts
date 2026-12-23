import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';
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
import { getUtcPeriodKeys } from './sqlite-adapter.js';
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

export class PostgresAdapter implements DatabaseRepository {
  private pool: Pool;

  constructor(databaseUrl: string, maxConnections = 20) {
    const isLocalHost = /^postgres(ql)?:\/\/[^@]*@?(localhost|127\.0\.0\.1|postgres)(:|\/|$)/i.test(
      databaseUrl,
    );
    const disableSsl = /[?&]sslmode=disable/i.test(databaseUrl);
    this.pool = new Pool({
      connectionString: databaseUrl,
      max: maxConnections,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      ...(!isLocalHost && !disableSsl ? { ssl: { rejectUnauthorized: false } } : {}),
    });
  }

  async init(): Promise<void> {
    // Run migrations idempotently if tables do not exist yet, and seed countries
    const client = await this.pool.connect();
    try {
      await client.query('SELECT pg_advisory_lock(46491242)');
      await client.query(
        fs.readFileSync(
          path.resolve(process.cwd(), 'supabase/migrations/000_request_user.sql'),
          'utf8',
        ),
      );
      const check = await client.query("SELECT to_regclass('public.profiles') AS tbl");
      if (!check.rows[0]?.tbl) {
        const m1 = fs.readFileSync(
          path.resolve(process.cwd(), 'supabase/migrations/001_initial_schema.sql'),
          'utf8',
        );
        const m2 = fs.readFileSync(
          path.resolve(process.cwd(), 'supabase/migrations/002_rls_and_functions.sql'),
          'utf8',
        );
        await client.query(m1);
        await client.query(m2);
      }

      const aiCheck = await client.query("SELECT to_regclass('public.ai_matches') AS tbl");
      if (!aiCheck.rows[0]?.tbl) {
        const m3 = fs.readFileSync(
          path.resolve(process.cwd(), 'supabase/migrations/003_ai_opponents.sql'),
          'utf8',
        );
        await client.query(m3);
      }

      const m4 = fs.readFileSync(
        path.resolve(process.cwd(), 'supabase/migrations/004_emotes_and_sharing.sql'),
        'utf8',
      );
      await client.query(m4);

      const m5 = fs.readFileSync(
        path.resolve(process.cwd(), 'supabase/migrations/005_guest_play_and_country_flags.sql'),
        'utf8',
      );
      await client.query(m5);

      // Ensure local_credentials table exists if local auth is paired with Postgres in Docker
      await client.query(`
        CREATE TABLE IF NOT EXISTS public.local_credentials (
          id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
          email TEXT NOT NULL UNIQUE,
          password_hash TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);

      await client.query('ALTER TABLE public.local_credentials ENABLE ROW LEVEL SECURITY');
      await client.query(
        fs.readFileSync(
          path.resolve(process.cwd(), 'supabase/migrations/006_server_writes.sql'),
          'utf8',
        ),
      );
      const cntRes = await client.query('SELECT COUNT(*)::int AS cnt FROM public.countries');
      const countries = getAllCountries();
      if (cntRes.rows[0].cnt !== countries.length) {
        await client.query('BEGIN');
        try {
          for (const c of countries) {
            await client.query(
              `INSERT INTO public.countries (
                iso2, iso3, numeric_code, name, official_name, region, subregion,
                flag_url, accepted_names, eligible_flag_roulette, eligible_country_hangman,
                eligible_border_battle, sovereignty_status
              ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11,$12,'sovereign')
              ON CONFLICT (iso3) DO UPDATE SET
                name = EXCLUDED.name,
                flag_url = EXCLUDED.flag_url,
                accepted_names = EXCLUDED.accepted_names,
                eligible_flag_roulette = EXCLUDED.eligible_flag_roulette,
                eligible_country_hangman = EXCLUDED.eligible_country_hangman,
                eligible_border_battle = EXCLUDED.eligible_border_battle`,
              [
                c.iso2,
                c.iso3,
                c.numericCode,
                c.name,
                c.officialName,
                c.region,
                c.subregion,
                c.flagUrl,
                JSON.stringify(c.acceptedNames),
                c.eligibleFlagRoulette,
                c.eligibleCountryHangman,
                c.eligibleBorderBattle,
              ],
            );
          }
          await client.query('COMMIT');
        } catch (err) {
          await client.query('ROLLBACK');
          throw err;
        }
      }
    } finally {
      try {
        await client.query('SELECT pg_advisory_unlock(46491242)');
      } finally {
        client.release();
      }
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }

  async healthCheck(): Promise<boolean> {
    try {
      await this.pool.query('SELECT 1');
      return true;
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
    const client = await this.pool.connect();
    const avatarUrl = params.avatarUrl || '/avatars/globe.svg';
    const emailLower = params.email.trim().toLowerCase();
    try {
      await client.query('BEGIN');
      await client.query(
        `INSERT INTO public.profiles (
          id, username, avatar_url, country_iso2, country_iso3, country_name, flag_url, is_guest
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, FALSE)`,
        [
          params.id,
          params.username,
          avatarUrl,
          params.countryIso2 ?? null,
          params.countryIso3 ?? null,
          params.countryName ?? null,
          params.flagUrl ?? null,
        ],
      );
      await client.query(
        'INSERT INTO public.local_credentials (id, email, password_hash) VALUES ($1, $2, $3)',
        [params.id, emailLower, params.passwordHash],
      );
      await client.query('INSERT INTO public.player_stats (player_id) VALUES ($1)', [params.id]);
      await client.query('INSERT INTO public.player_ratings (player_id) VALUES ($1)', [params.id]);
      await client.query('COMMIT');
      return { id: params.id, email: emailLower, username: params.username, avatarUrl };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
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
    const client = await this.pool.connect();
    const avatarUrl = params.avatarUrl || '/avatars/globe.svg';
    try {
      await client.query('BEGIN');
      await client.query(
        `INSERT INTO public.profiles (
          id, username, avatar_url, country_iso2, country_iso3, country_name, flag_url, is_guest
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE)`,
        [
          params.id,
          params.username,
          avatarUrl,
          params.countryIso2 ?? null,
          params.countryIso3 ?? null,
          params.countryName ?? null,
          params.flagUrl ?? null,
        ],
      );
      await client.query('INSERT INTO public.player_stats (player_id) VALUES ($1)', [params.id]);
      await client.query('INSERT INTO public.player_ratings (player_id) VALUES ($1)', [params.id]);
      await client.query('COMMIT');
      return {
        id: params.id,
        email: `${params.id}@guest.local`,
        username: params.username,
        avatarUrl,
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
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
    const existing = await this.pool.query(
      'SELECT id, username, avatar_url FROM public.profiles WHERE id = $1',
      [params.id],
    );
    if (existing.rows[0]) {
      return {
        id: existing.rows[0].id,
        email: params.email,
        username: existing.rows[0].username,
        avatarUrl: existing.rows[0].avatar_url,
      };
    }

    const client = await this.pool.connect();
    const avatarUrl = params.avatarUrl || '/avatars/globe.svg';
    try {
      await client.query('BEGIN');
      await client.query(
        `INSERT INTO public.profiles (
          id, username, avatar_url, country_iso2, country_iso3, country_name, flag_url, is_guest
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, FALSE)`,
        [
          params.id,
          params.username,
          avatarUrl,
          params.countryIso2 ?? null,
          params.countryIso3 ?? null,
          params.countryName ?? null,
          params.flagUrl ?? null,
        ],
      );
      await client.query('INSERT INTO public.player_stats (player_id) VALUES ($1)', [params.id]);
      await client.query('INSERT INTO public.player_ratings (player_id) VALUES ($1)', [params.id]);
      await client.query('COMMIT');
      return { id: params.id, email: params.email, username: params.username, avatarUrl };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async findLocalUserByEmailOrUsername(identifier: string): Promise<AuthUserRecord | null> {
    const norm = identifier.trim().toLowerCase();
    const res = await this.pool.query(
      `SELECT p.id, lc.email, p.username, p.avatar_url, lc.password_hash
       FROM public.profiles p
       JOIN public.local_credentials lc ON lc.id = p.id
       WHERE LOWER(lc.email) = $1 OR LOWER(p.username) = $1
       LIMIT 1`,
      [norm],
    );
    const row = res.rows[0];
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
    const res = await this.pool.query(
      `SELECT p.id, p.username, p.avatar_url, p.country_iso2, p.country_iso3, p.country_name, p.flag_url, p.is_guest,
              r.rating, s.wins, s.losses, s.draws
       FROM public.profiles p
       JOIN public.player_ratings r ON r.player_id = p.id
       JOIN public.player_stats s ON s.player_id = p.id
       WHERE p.id = $1`,
      [playerId],
    );
    const row = res.rows[0];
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
    const res = await this.pool.query(
      `SELECT
        p.id, p.username, p.avatar_url, p.country_iso2, p.country_name, p.flag_url, p.is_guest, p.created_at,
        r.rating, r.weekly_score, r.monthly_score, r.weekly_period_key, r.monthly_period_key,
        s.wins, s.losses, s.draws, s.total_matches, s.highest_score,
        s.current_win_streak, s.best_win_streak,
        s.flag_roulette_matches, s.country_hangman_matches, s.border_battle_matches
       FROM public.profiles p
       JOIN public.player_ratings r ON r.player_id = p.id
       JOIN public.player_stats s ON s.player_id = p.id
       WHERE ${identifier.id ? 'p.id = $1' : 'LOWER(p.username) = LOWER($1)'}
       LIMIT 1`,
      [identifier.id ?? identifier.username ?? ''],
    );
    const row = res.rows[0];
    if (!row) return null;

    const globalRank = await this.getPlayerGlobalRank(row.id);
    const { weekKey, monthKey } = getUtcPeriodKeys();

    const modeCounts: Array<{ mode: GameMode; count: number }> = [
      { mode: 'FLAG_ROULETTE', count: row.flag_roulette_matches },
      { mode: 'COUNTRY_HANGMAN', count: row.country_hangman_matches },
      { mode: 'BORDER_BATTLE', count: row.border_battle_matches },
    ];
    modeCounts.sort((a, b) => b.count - a.count);

    const hist = await this.pool.query(
      `SELECT rating_after, delta, match_id, created_at
       FROM public.rating_history
       WHERE player_id = $1
       ORDER BY created_at DESC
       LIMIT 20`,
      [row.id],
    );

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
      createdAt: new Date(row.created_at).toISOString(),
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
      favoriteGameMode: modeCounts[0].count > 0 ? modeCounts[0].mode : null,
      weeklyScore: row.weekly_period_key === weekKey ? row.weekly_score : 0,
      monthlyScore: row.monthly_period_key === monthKey ? row.monthly_score : 0,
      ratingHistory: hist.rows.reverse().map((h) => ({
        rating: h.rating_after,
        delta: h.delta,
        matchId: h.match_id,
        recordedAt: new Date(h.created_at).toISOString(),
      })),
    };
  }

  async getUserSettings(playerId: string): Promise<UserSettingsRecord | null> {
    const res = await this.pool.query(
      'SELECT id, username, avatar_url, country_iso2, country_iso3, country_name, flag_url, preferred_region, sound_enabled, animations_enabled FROM public.profiles WHERE id = $1',
      [playerId],
    );
    const row = res.rows[0];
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
      soundEnabled: row.sound_enabled,
      animationsEnabled: row.animations_enabled,
    };
  }

  async updateUserSettings(
    playerId: string,
    settings: UserSettingsInput,
  ): Promise<UserSettingsRecord | null> {
    await this.pool.query(
      `UPDATE public.profiles
       SET avatar_url = COALESCE($2, avatar_url),
           country_iso2 = COALESCE($3, country_iso2),
           country_iso3 = COALESCE($4, country_iso3),
           country_name = COALESCE($5, country_name),
           flag_url = COALESCE($6, flag_url),
           preferred_region = COALESCE($7, preferred_region),
           sound_enabled = COALESCE($8, sound_enabled),
           animations_enabled = COALESCE($9, animations_enabled),
           updated_at = NOW()
       WHERE id = $1`,
      [
        playerId,
        settings.avatarUrl ?? null,
        settings.countryIso2 ?? null,
        settings.countryIso3 ?? null,
        settings.countryName ?? null,
        settings.flagUrl ?? null,
        settings.preferredRegion ?? null,
        settings.soundEnabled ?? null,
        settings.animationsEnabled ?? null,
      ],
    );
    return this.getUserSettings(playerId);
  }

  async getUserEmoteDeck(playerId: string): Promise<UserEmoteDeckRecord | null> {
    const res = await this.pool.query(
      'SELECT equipped_emotes, favorite_emotes, mute_emotes FROM public.profiles WHERE id = $1',
      [playerId],
    );
    const row = res.rows[0];
    if (!row) return null;
    const equipped = Array.isArray(row.equipped_emotes) ? row.equipped_emotes : [];
    const favorites = Array.isArray(row.favorite_emotes) ? row.favorite_emotes : [];
    return {
      equippedEmotes: equipped.length === 8 ? equipped : [...DEFAULT_EQUIPPED_EMOTES],
      favoriteEmotes: favorites,
      muteEmotes: Boolean(row.mute_emotes),
    };
  }

  async updateUserEmoteDeck(
    playerId: string,
    input: Partial<UserEmoteDeckRecord>,
  ): Promise<UserEmoteDeckRecord | null> {
    await this.pool.query(
      `UPDATE public.profiles
       SET equipped_emotes = COALESCE($2::jsonb, equipped_emotes),
           favorite_emotes = COALESCE($3::jsonb, favorite_emotes),
           mute_emotes = COALESCE($4, mute_emotes),
           updated_at = NOW()
       WHERE id = $1`,
      [
        playerId,
        input.equippedEmotes ? JSON.stringify(input.equippedEmotes) : null,
        input.favoriteEmotes ? JSON.stringify(input.favoriteEmotes) : null,
        input.muteEmotes ?? null,
      ],
    );
    return this.getUserEmoteDeck(playerId);
  }

  async createMatch(input: CreateMatchInput): Promise<void> {
    await this.pool.query(
      'INSERT INTO public.matches (id, mode, state, player1_id, player2_id) VALUES ($1,$2,$3,$4,$5)',
      [input.id, input.mode, input.state, input.player1Id, input.player2Id],
    );
  }

  async updateMatchState(
    matchId: string,
    state: MatchState,
    extra?: { startedAt?: string; completedAt?: string; abandonmentReason?: string },
  ): Promise<void> {
    await this.pool.query(
      `UPDATE public.matches
       SET state = $2,
           started_at = COALESCE($3::timestamptz, started_at),
           completed_at = COALESCE($4::timestamptz, completed_at),
           abandonment_reason = COALESCE($5, abandonment_reason)
       WHERE id = $1`,
      [
        matchId,
        state,
        extra?.startedAt ?? null,
        extra?.completedAt ?? null,
        extra?.abandonmentReason ?? null,
      ],
    );
  }

  async createMatchRound(input: CreateRoundInput): Promise<void> {
    await this.pool.query(
      `INSERT INTO public.match_rounds (id, match_id, round_number, country_iso3, choices_json, started_at, ends_at)
       VALUES ($1,$2,$3,$4,$5::jsonb,$6::timestamptz,$7::timestamptz)
       ON CONFLICT (match_id, round_number) DO NOTHING`,
      [
        input.id,
        input.matchId,
        input.roundNumber,
        input.countryIso3,
        input.choicesJson ? JSON.stringify(input.choicesJson) : null,
        input.startedAt,
        input.endsAt,
      ],
    );
  }

  async completeMatchRound(roundId: string, completedAt: string): Promise<void> {
    await this.pool.query(
      'UPDATE public.match_rounds SET completed_at = $2::timestamptz WHERE id = $1',
      [roundId, completedAt],
    );
  }

  async savePlayerAnswer(input: SaveAnswerInput): Promise<void> {
    await this.pool.query(
      `INSERT INTO public.player_answers (
        id, match_id, round_id, player_id, submitted_answer, is_correct,
        points_awarded, base_points, first_bonus, speed_bonus, response_time_ms, received_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::timestamptz)
      ON CONFLICT (round_id, player_id) DO NOTHING`,
      [
        input.id,
        input.matchId,
        input.roundId,
        input.playerId,
        input.submittedAnswer,
        input.isCorrect,
        input.pointsAwarded,
        input.basePoints,
        input.firstBonus,
        input.speedBonus,
        input.responseTimeMs,
        input.receivedAt,
      ],
    );
  }

  async finalizeMatchTransactional(input: FinalizeMatchInput): Promise<boolean> {
    const res = await this.pool.query(
      'SELECT public.finalize_match_transaction($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) AS applied',
      [
        input.matchId,
        input.finalState,
        input.player1Score,
        input.player2Score,
        input.winnerId,
        input.isDraw,
        input.abandonmentReason,
        input.player1RatingAfter,
        input.player2RatingAfter,
        input.player1Delta,
        input.player2Delta,
      ],
    );
    return Boolean(res.rows[0]?.applied);
  }

  async getMatchHistory(playerId: string, limit = 25): Promise<MatchHistorySummary[]> {
    const res = await this.pool.query(
      `SELECT
        m.id, m.mode, m.state, m.player1_id, m.player2_id,
        m.player1_score, m.player2_score, m.winner_id, m.is_draw,
        COALESCE(m.completed_at, m.created_at) AS played_at,
        p1.username AS p1_name, p1.avatar_url AS p1_avatar, r1.rating AS p1_rating,
        p2.username AS p2_name, p2.avatar_url AS p2_avatar, r2.rating AS p2_rating,
        COALESCE(rh.delta, 0) AS rating_delta,
        answers.my_correct, answers.opponent_correct, answers.rounds_played
       FROM public.matches m
       JOIN public.profiles p1 ON p1.id = m.player1_id
       JOIN public.player_ratings r1 ON r1.player_id = p1.id
       JOIN public.profiles p2 ON p2.id = m.player2_id
       JOIN public.player_ratings r2 ON r2.player_id = p2.id
       LEFT JOIN public.rating_history rh ON rh.match_id = m.id AND rh.player_id = $1
       CROSS JOIN LATERAL (
         SELECT
           COUNT(*) FILTER (WHERE player_id = $1 AND is_correct)::int AS my_correct,
           COUNT(*) FILTER (WHERE player_id <> $1 AND is_correct)::int AS opponent_correct,
           COUNT(*) FILTER (WHERE player_id = $1)::int AS rounds_played
         FROM public.player_answers WHERE match_id = m.id
       ) answers
       WHERE (m.player1_id = $1 OR m.player2_id = $1)
         AND m.state IN ('MATCH_COMPLETED', 'ABANDONED')
       ORDER BY COALESCE(m.completed_at, m.created_at) DESC
       LIMIT $2`,
      [playerId, limit],
    );

    return res.rows.map((r) => {
      const isP1 = r.player1_id === playerId;
      const opp = isP1
        ? { id: r.player2_id, username: r.p2_name, avatarUrl: r.p2_avatar, rating: r.p2_rating }
        : { id: r.player1_id, username: r.p1_name, avatarUrl: r.p1_avatar, rating: r.p1_rating };

      let outcome: 'WIN' | 'LOSS' | 'DRAW' | 'ABANDONED' = 'LOSS';
      if (r.is_draw) outcome = 'DRAW';
      else if (r.winner_id === playerId) outcome = 'WIN';
      else if (r.state === 'ABANDONED' && !r.winner_id) outcome = 'ABANDONED';

      return {
        matchId: r.id,
        mode: r.mode,
        state: r.state,
        playedAt: new Date(r.played_at).toISOString(),
        opponent: opp,
        myScore: isP1 ? r.player1_score : r.player2_score,
        opponentScore: isP1 ? r.player2_score : r.player1_score,
        myCorrect: r.my_correct,
        opponentCorrect: r.opponent_correct,
        outcome,
        ratingDelta: r.rating_delta,
        accuracyPercent: Math.round((r.my_correct / Math.max(1, r.rounds_played)) * 100),
      };
    });
  }

  async getMatchDetail(
    matchId: string,
    requesterId: string | null,
  ): Promise<MatchDetailRecord | null> {
    const res = await this.pool.query('SELECT * FROM public.matches WHERE id = $1', [matchId]);
    const m = res.rows[0];
    if (!m) return null;
    const isFinished = m.state === 'MATCH_COMPLETED' || m.state === 'ABANDONED';
    const isParticipant =
      requesterId !== null && (requesterId === m.player1_id || requesterId === m.player2_id);
    if (!isFinished && !isParticipant) return null;

    const p1 = await this.getPlayerSummary(m.player1_id);
    const p2 = await this.getPlayerSummary(m.player2_id);
    if (!p1 || !p2) return null;

    const roundsRes = await this.pool.query(
      'SELECT * FROM public.match_rounds WHERE match_id = $1 ORDER BY round_number ASC',
      [matchId],
    );

    const rounds = await Promise.all(
      roundsRes.rows.map(async (rr) => {
        const roundDone = rr.completed_at !== null || isFinished;
        const ansRes = roundDone
          ? await this.pool.query('SELECT * FROM public.player_answers WHERE round_id = $1', [
              rr.id,
            ])
          : { rows: [] };
        return {
          roundNumber: rr.round_number,
          countryIso3: roundDone ? rr.country_iso3 : null,
          completedAt: rr.completed_at ? new Date(rr.completed_at).toISOString() : null,
          answers: ansRes.rows.map((a) => ({
            playerId: a.player_id,
            submittedAnswer: a.submitted_answer,
            isCorrect: a.is_correct,
            pointsAwarded: a.points_awarded,
            basePoints: a.base_points,
            firstBonus: a.first_bonus,
            speedBonus: a.speed_bonus,
            responseTimeMs: a.response_time_ms,
          })),
        };
      }),
    );

    const changes = (
      await this.pool.query(
        'SELECT player_id,rating_before,rating_after FROM public.rating_history WHERE match_id=$1',
        [matchId],
      )
    ).rows as Array<{ player_id: string; rating_before: number; rating_after: number }>;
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
      isDraw: m.is_draw,
      abandonmentReason: m.abandonment_reason,
      startedAt: m.started_at ? new Date(m.started_at).toISOString() : null,
      completedAt: m.completed_at ? new Date(m.completed_at).toISOString() : null,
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
      const res = await this.pool.query(
        `SELECT p.id, p.username, p.avatar_url, p.flag_url, p.country_name, r.rating, s.wins, s.losses, s.draws, s.total_matches
         FROM public.profiles p
         JOIN public.player_ratings r ON r.player_id = p.id
         JOIN public.player_stats s ON s.player_id = p.id
         WHERE p.id = $1
            OR p.id IN (
              SELECT CASE WHEN requester_id = $1 THEN addressee_id ELSE requester_id END
              FROM public.friendships
              WHERE status = 'accepted' AND (requester_id = $1 OR addressee_id = $1)
            )
         ORDER BY r.rating DESC, s.wins DESC, p.username ASC
         LIMIT $2`,
        [params.viewerId, limit],
      );
      return res.rows.map((row, idx) => ({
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

      const res = await this.pool.query(
        `SELECT
          p.id, p.username, p.avatar_url, p.flag_url, p.country_name, r.rating,
          CASE WHEN r.${keyCol} = $1 THEN r.${col} ELSE 0 END AS period_score,
          s.wins, s.losses, s.draws, s.total_matches
         FROM public.profiles p
         JOIN public.player_ratings r ON r.player_id = p.id
         JOIN public.player_stats s ON s.player_id = p.id
         ORDER BY period_score DESC, r.rating DESC, p.username ASC
         LIMIT $2`,
        [keyVal, limit],
      );
      return res.rows.map((row, idx) => ({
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

    const res = await this.pool.query(
      `SELECT p.id, p.username, p.avatar_url, p.flag_url, p.country_name, r.rating, s.wins, s.losses, s.draws, s.total_matches
       FROM public.profiles p
       JOIN public.player_ratings r ON r.player_id = p.id
       JOIN public.player_stats s ON s.player_id = p.id
       ORDER BY r.rating DESC, s.wins DESC, p.username ASC
       LIMIT $1`,
      [limit],
    );
    return res.rows.map((row, idx) => ({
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
    const res = await this.pool.query(
      `SELECT
        COALESCE(UPPER(p.country_iso2), UPPER(p.country_iso3), LOWER(p.country_name)) AS country_key,
        MAX(p.country_iso2) AS country_iso2,
        MAX(p.country_iso3) AS country_iso3,
        MAX(p.country_name) AS country_name,
        MAX(p.flag_url) AS flag_url,
        COUNT(*)::int AS player_count,
        ROUND(AVG(r.rating))::int AS avg_rating,
        MAX(r.rating)::int AS top_rating,
        COALESCE(SUM(s.wins), 0)::int AS total_wins,
        COALESCE(SUM(s.total_matches), 0)::int AS total_matches,
        COALESCE(SUM(ans.correct_answers), 0)::int AS correct_answers,
        COALESCE(SUM(ans.total_answers), 0)::int AS total_answers
       FROM public.profiles p
       JOIN public.player_ratings r ON r.player_id = p.id
       JOIN public.player_stats s ON s.player_id = p.id
       LEFT JOIN (
         SELECT
           player_id,
           COUNT(*)::int AS total_answers,
           COUNT(*) FILTER (WHERE is_correct)::int AS correct_answers
         FROM public.player_answers
         GROUP BY player_id
       ) ans ON ans.player_id = p.id
       WHERE p.country_name IS NOT NULL AND TRIM(p.country_name) <> ''
       GROUP BY COALESCE(UPPER(p.country_iso2), UPPER(p.country_iso3), LOWER(p.country_name))
       ORDER BY avg_rating DESC, total_wins DESC, player_count DESC, country_name ASC
       LIMIT $1`,
      [safeLimit],
    );

    return res.rows.map((row, idx) => {
      const iso2 = String(row.country_iso2 ?? row.country_key ?? '').slice(0, 2).toLowerCase();
      const totalMatches = Number(row.total_matches) || 0;
      const totalWins = Number(row.total_wins) || 0;
      const totalAnswers = Number(row.total_answers) || 0;
      const correctAnswers = Number(row.correct_answers) || 0;
      return {
        rank: idx + 1,
        countryIso2: iso2,
        countryIso3: row.country_iso3 ?? undefined,
        countryName: row.country_name,
        flagUrl: row.flag_url || `/flags/${iso2}.svg`,
        playerCount: Number(row.player_count) || 0,
        avgRating: Number(row.avg_rating) || 1000,
        topRating: Number(row.top_rating) || 1000,
        totalWins,
        totalMatches,
        winRate: totalMatches > 0 ? Math.round((totalWins / totalMatches) * 1000) / 10 : 0,
        accuracyRate: totalAnswers > 0 ? Math.round((correctAnswers / totalAnswers) * 1000) / 10 : 0,
      };
    });
  }

  async getPlayerGlobalRank(playerId: string): Promise<number | null> {
    const res = await this.pool.query(
      `SELECT (1 + COUNT(*))::int AS rank
       FROM public.player_ratings r1
       JOIN public.player_ratings r2 ON r2.player_id = $1
       WHERE r1.rating > r2.rating`,
      [playerId],
    );
    return res.rows[0]?.rank ?? null;
  }

  async listFriendships(playerId: string): Promise<FriendshipRecord[]> {
    const res = await this.pool.query(
      `SELECT
        f.id, f.requester_id, f.addressee_id, f.status, f.created_at,
        p.id AS friend_id, p.username AS friend_username, p.avatar_url AS friend_avatar,
        r.rating AS friend_rating
       FROM public.friendships f
       JOIN public.profiles p ON p.id = CASE WHEN f.requester_id = $1 THEN f.addressee_id ELSE f.requester_id END
       JOIN public.player_ratings r ON r.player_id = p.id
       WHERE f.requester_id = $1 OR f.addressee_id = $1
       ORDER BY f.updated_at DESC`,
      [playerId],
    );
    return res.rows.map((r) => ({
      id: r.id,
      requesterId: r.requester_id,
      addresseeId: r.addressee_id,
      status: r.status,
      friendId: r.friend_id,
      friendUsername: r.friend_username,
      friendAvatarUrl: r.friend_avatar,
      friendRating: r.friend_rating,
      direction: r.requester_id === playerId ? 'outgoing' : 'incoming',
      createdAt: new Date(r.created_at).toISOString(),
    }));
  }

  async sendFriendRequest(
    requesterId: string,
    targetUsername: string,
  ): Promise<{ ok: boolean; error?: string }> {
    const tRes = await this.pool.query(
      'SELECT id FROM public.profiles WHERE LOWER(username) = LOWER($1)',
      [targetUsername.trim()],
    );
    const target = tRes.rows[0];
    if (!target) return { ok: false, error: 'Player username not found' };
    if (target.id === requesterId) return { ok: false, error: 'Cannot add yourself as a friend' };

    const ex = await this.pool.query(
      `SELECT id, status FROM public.friendships
       WHERE (requester_id = $1 AND addressee_id = $2)
          OR (requester_id = $2 AND addressee_id = $1)`,
      [requesterId, target.id],
    );
    if (ex.rows[0]) {
      return {
        ok: false,
        error:
          ex.rows[0].status === 'accepted' ? 'Already friends' : 'Friend request already pending',
      };
    }

    await this.pool.query(
      `INSERT INTO public.friendships (requester_id, addressee_id, status)
       VALUES ($1, $2, 'pending')`,
      [requesterId, target.id],
    );
    return { ok: true };
  }

  async respondFriendRequest(
    playerId: string,
    friendshipId: string,
    action: 'accept' | 'decline' | 'remove',
  ): Promise<{ ok: boolean; error?: string }> {
    const res = await this.pool.query('SELECT * FROM public.friendships WHERE id = $1', [
      friendshipId,
    ]);
    const row = res.rows[0];
    if (!row) return { ok: false, error: 'Friendship record not found' };
    if (row.requester_id !== playerId && row.addressee_id !== playerId) {
      return { ok: false, error: 'Not authorized' };
    }
    if (action === 'accept') {
      if (row.addressee_id !== playerId) {
        return { ok: false, error: 'Only recipient can accept' };
      }
      await this.pool.query(
        "UPDATE public.friendships SET status = 'accepted', updated_at = NOW() WHERE id = $1",
        [friendshipId],
      );
      return { ok: true };
    }
    await this.pool.query('DELETE FROM public.friendships WHERE id = $1', [friendshipId]);
    return { ok: true };
  }

  async getOrCreateDailyChallenge(input: DailyChallengeRecord): Promise<DailyChallengeRecord> {
    await this.pool.query(
      `INSERT INTO public.daily_challenges (id, challenge_date, mode, country_iso3, choices_json)
       VALUES ($1, $2::date, $3, $4, $5::jsonb)
       ON CONFLICT (challenge_date) DO NOTHING`,
      [
        input.id,
        input.challengeDate,
        input.mode,
        input.countryIso3,
        input.choicesJson ? JSON.stringify(input.choicesJson) : null,
      ],
    );
    const res = await this.pool.query(
      'SELECT * FROM public.daily_challenges WHERE challenge_date = $1::date',
      [input.challengeDate],
    );
    const row = res.rows[0];
    return {
      id: row.id,
      challengeDate: new Date(row.challenge_date).toISOString().slice(0, 10),
      mode: row.mode,
      countryIso3: row.country_iso3,
      choicesJson: row.choices_json,
    };
  }

  async getDailyAttempt(challengeId: string, playerId: string): Promise<DailyAttemptRecord | null> {
    const res = await this.pool.query(
      'SELECT * FROM public.daily_challenge_attempts WHERE daily_challenge_id = $1 AND player_id = $2',
      [challengeId, playerId],
    );
    const r = res.rows[0];
    if (!r) return null;
    return {
      id: r.id,
      dailyChallengeId: r.daily_challenge_id,
      playerId: r.player_id,
      submittedAnswer: r.submitted_answer,
      isCorrect: r.is_correct,
      score: r.score,
      responseTimeMs: r.response_time_ms,
      completedAt: new Date(r.completed_at).toISOString(),
    };
  }

  async saveDailyAttempt(attempt: DailyAttemptRecord): Promise<void> {
    await this.pool.query(
      `INSERT INTO public.daily_challenge_attempts (
        id, daily_challenge_id, player_id, submitted_answer, is_correct, score, response_time_ms, completed_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::timestamptz)`,
      [
        attempt.id,
        attempt.dailyChallengeId,
        attempt.playerId,
        attempt.submittedAnswer,
        attempt.isCorrect,
        attempt.score,
        attempt.responseTimeMs,
        attempt.completedAt,
      ],
    );
  }

  async getDailyLeaderboard(challengeId: string, limit = 25): Promise<DailyAttemptRecord[]> {
    const res = await this.pool.query(
      `SELECT a.*, p.username, p.avatar_url
       FROM public.daily_challenge_attempts a
       JOIN public.profiles p ON p.id = a.player_id
       WHERE a.daily_challenge_id = $1
       ORDER BY a.score DESC, a.response_time_ms ASC
       LIMIT $2`,
      [challengeId, limit],
    );
    return res.rows.map((r) => ({
      id: r.id,
      dailyChallengeId: r.daily_challenge_id,
      playerId: r.player_id,
      username: r.username,
      avatarUrl: r.avatar_url,
      submittedAnswer: r.submitted_answer,
      isCorrect: r.is_correct,
      score: r.score,
      responseTimeMs: r.response_time_ms,
      completedAt: new Date(r.completed_at).toISOString(),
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
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `INSERT INTO public.ai_matches (
          id, human_player_id, bot_id, bot_username, bot_avatar_url,
          bot_country_iso3, bot_country_name, bot_flag_url, bot_difficulty,
          bot_personality, mode, state, human_score, bot_score, winner_type,
          human_accuracy, bot_accuracy, rounds_json, started_at, completed_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18::jsonb,$19::timestamptz,$20::timestamptz)
        ON CONFLICT (id) DO NOTHING`,
        [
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
        ],
      );

      await client.query(
        `INSERT INTO public.ai_player_stats (player_id, matches_played, wins, losses, draws, highest_score, updated_at)
         VALUES ($1, 1, $2, $3, $4, $5, NOW())
         ON CONFLICT (player_id) DO UPDATE SET
           matches_played = public.ai_player_stats.matches_played + 1,
           wins = public.ai_player_stats.wins + EXCLUDED.wins,
           losses = public.ai_player_stats.losses + EXCLUDED.losses,
           draws = public.ai_player_stats.draws + EXCLUDED.draws,
           highest_score = GREATEST(public.ai_player_stats.highest_score, EXCLUDED.highest_score),
           updated_at = NOW()`,
        [
          input.humanPlayerId,
          input.winnerType === 'human' ? 1 : 0,
          input.winnerType === 'bot' ? 1 : 0,
          input.winnerType === 'draw' ? 1 : 0,
          input.humanScore,
        ],
      );
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async getAiMatchHistory(playerId: string, limit = 30): Promise<AiMatchSummary[]> {
    const res = await this.pool.query(
      `SELECT * FROM public.ai_matches
       WHERE human_player_id = $1
       ORDER BY completed_at DESC
       LIMIT $2`,
      [playerId, limit],
    );
    return res.rows.map((r) => ({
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
      rounds: r.rounds_json ?? [],
      playedAt: new Date(r.completed_at).toISOString(),
    }));
  }

  async getAiPlayerStats(playerId: string): Promise<AiPlayerStats> {
    const res = await this.pool.query('SELECT * FROM public.ai_player_stats WHERE player_id = $1', [
      playerId,
    ]);
    const row = res.rows[0];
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
    const res = await this.pool.query('SELECT COUNT(*)::int AS cnt FROM public.profiles');
    return res.rows[0]?.cnt ?? 0;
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
    const { weekKey, monthKey } = getUtcPeriodKeys();
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const rRes = await client.query(
        'SELECT rating FROM public.player_ratings WHERE player_id = $1 FOR UPDATE',
        [input.humanPlayerId],
      );
      const rBefore = rRes.rows[0]?.rating;
      if (typeof rBefore === 'number') {
        await client.query(
          `UPDATE public.player_ratings
           SET rating = $1,
               weekly_score = CASE WHEN weekly_period_key = $2 THEN weekly_score + $3 ELSE $3 END,
               monthly_score = CASE WHEN monthly_period_key = $4 THEN monthly_score + $3 ELSE $3 END,
               weekly_period_key = $2,
               monthly_period_key = $4,
               updated_at = NOW()
           WHERE player_id = $5`,
          [input.ratingAfter, weekKey, input.humanScore, monthKey, input.humanPlayerId],
        );

        await client.query(
          'INSERT INTO public.rating_history (player_id, match_id, rating_before, rating_after, delta) VALUES ($1, NULL, $2, $3, $4)',
          [input.humanPlayerId, rBefore, input.ratingAfter, input.ratingDelta],
        );

        await client.query(
          `UPDATE public.player_stats
           SET total_matches = total_matches + 1,
               wins = wins + $1,
               losses = losses + $2,
               draws = draws + $3,
               highest_score = GREATEST(highest_score, $4),
               current_win_streak = CASE WHEN $1 = 1 THEN current_win_streak + 1 ELSE 0 END,
               best_win_streak = GREATEST(best_win_streak, CASE WHEN $1 = 1 THEN current_win_streak + 1 ELSE best_win_streak END),
               flag_roulette_matches = flag_roulette_matches + $5,
               country_hangman_matches = country_hangman_matches + $6,
               border_battle_matches = border_battle_matches + $7,
               updated_at = NOW()
           WHERE player_id = $8`,
          [
            !input.isDraw && input.didWin ? 1 : 0,
            !input.isDraw && !input.didWin ? 1 : 0,
            input.isDraw ? 1 : 0,
            input.humanScore,
            input.mode === 'FLAG_ROULETTE' ? 1 : 0,
            input.mode === 'COUNTRY_HANGMAN' ? 1 : 0,
            input.mode === 'BORDER_BATTLE' ? 1 : 0,
            input.humanPlayerId,
          ],
        );
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }
}
