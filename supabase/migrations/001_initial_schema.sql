-- =============================================================================
-- Country Clash - Migration 001: Core Schema
-- PostgreSQL 15+ / Supabase Compatible
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Profiles (linked to auth.users in Supabase or standalone auth)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username TEXT NOT NULL UNIQUE,
  avatar_url TEXT NOT NULL DEFAULT '/avatars/globe.svg',
  preferred_region TEXT NOT NULL DEFAULT 'global',
  sound_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  animations_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT profiles_username_format CHECK (username ~ '^[a-zA-Z0-9_]{3,20}$')
);

CREATE INDEX IF NOT EXISTS idx_profiles_username_lower ON public.profiles (LOWER(username));

-- 2. Player Stats
CREATE TABLE IF NOT EXISTS public.player_stats (
  player_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  wins INTEGER NOT NULL DEFAULT 0 CHECK (wins >= 0),
  losses INTEGER NOT NULL DEFAULT 0 CHECK (losses >= 0),
  draws INTEGER NOT NULL DEFAULT 0 CHECK (draws >= 0),
  total_matches INTEGER NOT NULL DEFAULT 0 CHECK (total_matches >= 0),
  highest_score INTEGER NOT NULL DEFAULT 0 CHECK (highest_score >= 0),
  current_win_streak INTEGER NOT NULL DEFAULT 0 CHECK (current_win_streak >= 0),
  best_win_streak INTEGER NOT NULL DEFAULT 0 CHECK (best_win_streak >= 0),
  flag_roulette_matches INTEGER NOT NULL DEFAULT 0 CHECK (flag_roulette_matches >= 0),
  country_hangman_matches INTEGER NOT NULL DEFAULT 0 CHECK (country_hangman_matches >= 0),
  border_battle_matches INTEGER NOT NULL DEFAULT 0 CHECK (border_battle_matches >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Player Ratings (separated lifetime Elo from weekly & monthly scores)
CREATE TABLE IF NOT EXISTS public.player_ratings (
  player_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL DEFAULT 1000 CHECK (rating >= 100),
  weekly_score INTEGER NOT NULL DEFAULT 0 CHECK (weekly_score >= 0),
  monthly_score INTEGER NOT NULL DEFAULT 0 CHECK (monthly_score >= 0),
  weekly_period_key TEXT NOT NULL DEFAULT TO_CHAR(NOW() AT TIME ZONE 'UTC', 'IYYY-"W"IW'),
  monthly_period_key TEXT NOT NULL DEFAULT TO_CHAR(NOW() AT TIME ZONE 'UTC', 'YYYY-MM'),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_player_ratings_global ON public.player_ratings (rating DESC, updated_at ASC);
CREATE INDEX IF NOT EXISTS idx_player_ratings_weekly ON public.player_ratings (weekly_period_key, weekly_score DESC);
CREATE INDEX IF NOT EXISTS idx_player_ratings_monthly ON public.player_ratings (monthly_period_key, monthly_score DESC);

-- 4. Rating History
CREATE TABLE IF NOT EXISTS public.rating_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  player_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  match_id UUID,
  rating_before INTEGER NOT NULL,
  rating_after INTEGER NOT NULL,
  delta INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rating_history_player ON public.rating_history (player_id, created_at DESC);

-- 5. Game Modes
CREATE TABLE IF NOT EXISTS public.game_modes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE CHECK (code IN ('FLAG_ROULETTE', 'COUNTRY_HANGMAN', 'BORDER_BATTLE')),
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  rounds_per_match INTEGER NOT NULL DEFAULT 5,
  round_duration_sec INTEGER NOT NULL DEFAULT 20,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.game_modes (code, name, description, rounds_per_match, round_duration_sec)
VALUES
  ('FLAG_ROULETTE', 'Flag Roulette', 'Identify the sovereign country from its national flag on an interactive world map.', 5, 20),
  ('COUNTRY_HANGMAN', 'Country Hangman', 'Guess the hidden country name simultaneously on independent boards.', 5, 20),
  ('BORDER_BATTLE', 'Border Battle', 'Match a real geographic country silhouette to one of four national flags.', 5, 20)
ON CONFLICT (code) DO NOTHING;

-- 6. Countries
CREATE TABLE IF NOT EXISTS public.countries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  iso2 CHAR(2) NOT NULL UNIQUE,
  iso3 CHAR(3) NOT NULL UNIQUE,
  numeric_code CHAR(3) NOT NULL UNIQUE,
  name TEXT NOT NULL,
  official_name TEXT NOT NULL,
  region TEXT NOT NULL,
  subregion TEXT NOT NULL,
  flag_url TEXT NOT NULL,
  accepted_names JSONB NOT NULL DEFAULT '[]'::jsonb,
  eligible_flag_roulette BOOLEAN NOT NULL DEFAULT TRUE,
  eligible_country_hangman BOOLEAN NOT NULL DEFAULT TRUE,
  eligible_border_battle BOOLEAN NOT NULL DEFAULT TRUE,
  sovereignty_status TEXT NOT NULL DEFAULT 'sovereign',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_countries_eligibility ON public.countries (
  eligible_flag_roulette,
  eligible_country_hangman,
  eligible_border_battle
);

-- 7. Matches
CREATE TABLE IF NOT EXISTS public.matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  mode TEXT NOT NULL REFERENCES public.game_modes(code),
  state TEXT NOT NULL CHECK (
    state IN (
      'WAITING',
      'MATCHED',
      'READY',
      'COUNTDOWN',
      'ACTIVE',
      'ROUND_COMPLETED',
      'MATCH_COMPLETED',
      'ABANDONED',
      'CANCELLED'
    )
  ),
  player1_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  player2_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  player1_score INTEGER NOT NULL DEFAULT 0,
  player2_score INTEGER NOT NULL DEFAULT 0,
  winner_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  is_draw BOOLEAN NOT NULL DEFAULT FALSE,
  abandonment_reason TEXT,
  rating_applied BOOLEAN NOT NULL DEFAULT FALSE,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT matches_distinct_players CHECK (player1_id <> player2_id)
);

CREATE INDEX IF NOT EXISTS idx_matches_players ON public.matches (player1_id, player2_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_matches_state ON public.matches (state, created_at DESC);

ALTER TABLE public.rating_history
  ADD CONSTRAINT fk_rating_history_match
  FOREIGN KEY (match_id) REFERENCES public.matches(id) ON DELETE SET NULL;

-- 8. Match Rounds
CREATE TABLE IF NOT EXISTS public.match_rounds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  round_number INTEGER NOT NULL CHECK (round_number BETWEEN 1 AND 5),
  country_iso3 CHAR(3) NOT NULL,
  choices_json JSONB,
  started_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  completed_at TIMESTAMPTZ,
  UNIQUE (match_id, round_number)
);

CREATE INDEX IF NOT EXISTS idx_match_rounds_match ON public.match_rounds (match_id, round_number);

-- 9. Player Answers
CREATE TABLE IF NOT EXISTS public.player_answers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  round_id UUID NOT NULL REFERENCES public.match_rounds(id) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  submitted_answer TEXT,
  is_correct BOOLEAN NOT NULL DEFAULT FALSE,
  points_awarded INTEGER NOT NULL DEFAULT 0 CHECK (points_awarded >= 0),
  base_points INTEGER NOT NULL DEFAULT 0 CHECK (base_points >= 0),
  first_bonus INTEGER NOT NULL DEFAULT 0 CHECK (first_bonus >= 0),
  speed_bonus INTEGER NOT NULL DEFAULT 0 CHECK (speed_bonus >= 0),
  response_time_ms INTEGER,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (round_id, player_id)
);

CREATE INDEX IF NOT EXISTS idx_player_answers_match_player ON public.player_answers (match_id, player_id);

-- 10. Leaderboard Snapshots
CREATE TABLE IF NOT EXISTS public.leaderboard_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  period_type TEXT NOT NULL CHECK (period_type IN ('global', 'weekly', 'monthly')),
  period_key TEXT NOT NULL,
  player_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  rank INTEGER NOT NULL CHECK (rank >= 1),
  rating INTEGER NOT NULL,
  period_score INTEGER NOT NULL DEFAULT 0,
  captured_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (period_type, period_key, player_id)
);

CREATE INDEX IF NOT EXISTS idx_leaderboard_snapshots_period
  ON public.leaderboard_snapshots (period_type, period_key, rank ASC);

-- 11. Daily Challenges & Attempts
CREATE TABLE IF NOT EXISTS public.daily_challenges (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge_date DATE NOT NULL UNIQUE,
  mode TEXT NOT NULL REFERENCES public.game_modes(code),
  country_iso3 CHAR(3) NOT NULL,
  choices_json JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.daily_challenge_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  daily_challenge_id UUID NOT NULL REFERENCES public.daily_challenges(id) ON DELETE CASCADE,
  player_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  submitted_answer TEXT,
  is_correct BOOLEAN NOT NULL DEFAULT FALSE,
  score INTEGER NOT NULL DEFAULT 0 CHECK (score >= 0),
  response_time_ms INTEGER NOT NULL,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (daily_challenge_id, player_id)
);

CREATE INDEX IF NOT EXISTS idx_daily_attempts_challenge
  ON public.daily_challenge_attempts (daily_challenge_id, score DESC, response_time_ms ASC);

-- 12. Friendships
CREATE TABLE IF NOT EXISTS public.friendships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  addressee_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'blocked')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (requester_id, addressee_id),
  CONSTRAINT friendships_no_self CHECK (requester_id <> addressee_id)
);

CREATE INDEX IF NOT EXISTS idx_friendships_users ON public.friendships (requester_id, addressee_id, status);
