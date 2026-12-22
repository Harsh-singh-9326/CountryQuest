-- =============================================================================
-- Country Clash - Migration 003: AI Bot Matches & Separate AI Statistics
-- Ensures AI matches never pollute competitive human Elo or ranked leaderboards.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.ai_matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  human_player_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  bot_id TEXT NOT NULL,
  bot_username TEXT NOT NULL,
  bot_avatar_url TEXT NOT NULL,
  bot_country_iso3 CHAR(3) NOT NULL,
  bot_country_name TEXT NOT NULL,
  bot_flag_url TEXT NOT NULL,
  bot_difficulty TEXT NOT NULL CHECK (bot_difficulty IN ('easy', 'medium', 'hard', 'expert')),
  bot_personality TEXT NOT NULL,
  mode TEXT NOT NULL REFERENCES public.game_modes(code),
  state TEXT NOT NULL CHECK (state IN ('MATCH_COMPLETED', 'ABANDONED')),
  human_score INTEGER NOT NULL DEFAULT 0,
  bot_score INTEGER NOT NULL DEFAULT 0,
  winner_type TEXT NOT NULL CHECK (winner_type IN ('human', 'bot', 'draw', 'abandoned')),
  human_accuracy INTEGER NOT NULL DEFAULT 0,
  bot_accuracy INTEGER NOT NULL DEFAULT 0,
  rounds_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_matches_player
  ON public.ai_matches (human_player_id, completed_at DESC);

CREATE TABLE IF NOT EXISTS public.ai_player_stats (
  player_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  matches_played INTEGER NOT NULL DEFAULT 0 CHECK (matches_played >= 0),
  wins INTEGER NOT NULL DEFAULT 0 CHECK (wins >= 0),
  losses INTEGER NOT NULL DEFAULT 0 CHECK (losses >= 0),
  draws INTEGER NOT NULL DEFAULT 0 CHECK (draws >= 0),
  highest_score INTEGER NOT NULL DEFAULT 0 CHECK (highest_score >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.ai_matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_player_stats ENABLE ROW LEVEL SECURITY;

CREATE POLICY "ai_matches_owner_read" ON public.ai_matches
  FOR SELECT USING (public.cc_request_user() = human_player_id);

CREATE POLICY "ai_player_stats_owner_read" ON public.ai_player_stats
  FOR SELECT USING (public.cc_request_user() = player_id);
