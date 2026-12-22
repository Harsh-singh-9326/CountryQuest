-- =============================================================================
-- Country Clash - Migration 002: Row Level Security & Transactional Finalizer
-- =============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_ratings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rating_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_modes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.countries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.match_rounds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.player_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leaderboard_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_challenge_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.friendships ENABLE ROW LEVEL SECURITY;

-- Profiles: public read, self update of non-privileged preferences only
CREATE POLICY "profiles_public_read" ON public.profiles
  FOR SELECT USING (true);

CREATE POLICY "profiles_self_update" ON public.profiles
  FOR UPDATE USING (public.cc_request_user() = id)
  WITH CHECK (public.cc_request_user() = id);

-- Stats, Ratings, Rating History, Snapshots, Game Modes, Countries: read-only for clients
CREATE POLICY "player_stats_public_read" ON public.player_stats
  FOR SELECT USING (true);

CREATE POLICY "player_ratings_public_read" ON public.player_ratings
  FOR SELECT USING (true);

CREATE POLICY "rating_history_public_read" ON public.rating_history
  FOR SELECT USING (true);

CREATE POLICY "game_modes_public_read" ON public.game_modes
  FOR SELECT USING (true);

CREATE POLICY "countries_public_read" ON public.countries
  FOR SELECT USING (true);

CREATE POLICY "leaderboard_snapshots_public_read" ON public.leaderboard_snapshots
  FOR SELECT USING (true);

-- Matches: participants can read their matches; finished matches readable for leaderboards/history
CREATE POLICY "matches_read_completed_or_participant" ON public.matches
  FOR SELECT USING (
    state IN ('MATCH_COMPLETED', 'ABANDONED')
    OR public.cc_request_user() = player1_id
    OR public.cc_request_user() = player2_id
  );

-- Match rounds: NEVER expose uncompleted round answers directly to clients via RLS!
CREATE POLICY "match_rounds_read_only_after_completion" ON public.match_rounds
  FOR SELECT USING (
    completed_at IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.matches m
      WHERE m.id = match_rounds.match_id
        AND (m.state IN ('MATCH_COMPLETED', 'ABANDONED') OR public.cc_request_user() IN (m.player1_id, m.player2_id))
    )
  );

-- Player answers: readable only after match round completes
CREATE POLICY "player_answers_read_after_round" ON public.player_answers
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.match_rounds r
      WHERE r.id = player_answers.round_id
        AND r.completed_at IS NOT NULL
    )
  );

-- Daily challenges: answers hidden until completed/backend served; attempts readable by owner
CREATE POLICY "daily_attempts_owner_read" ON public.daily_challenge_attempts
  FOR SELECT USING (public.cc_request_user() = player_id);

-- Friendships: participants only
CREATE POLICY "friendships_participant_read" ON public.friendships
  FOR SELECT USING (public.cc_request_user() IN (requester_id, addressee_id));

CREATE POLICY "friendships_requester_insert" ON public.friendships
  FOR INSERT WITH CHECK (public.cc_request_user() = requester_id AND status = 'pending');

CREATE POLICY "friendships_participant_update" ON public.friendships
  FOR UPDATE USING (public.cc_request_user() IN (requester_id, addressee_id));

CREATE POLICY "friendships_participant_delete" ON public.friendships
  FOR DELETE USING (public.cc_request_user() IN (requester_id, addressee_id));

-- =============================================================================
-- Transactional Idempotent Match Finalization Function (Server Service Role Only)
-- =============================================================================
CREATE OR REPLACE FUNCTION public.finalize_match_transaction(
  p_match_id UUID,
  p_final_state TEXT,
  p_player1_score INTEGER,
  p_player2_score INTEGER,
  p_winner_id UUID,
  p_is_draw BOOLEAN,
  p_abandonment_reason TEXT,
  p_p1_rating_after INTEGER,
  p_p2_rating_after INTEGER,
  p_p1_delta INTEGER,
  p_p2_delta INTEGER
) RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY INVOKER
AS $$
DECLARE
  v_match RECORD;
  v_p1_rating_before INTEGER;
  v_p2_rating_before INTEGER;
  v_week_key TEXT := TO_CHAR(NOW() AT TIME ZONE 'UTC', 'IYYY-"W"IW');
  v_month_key TEXT := TO_CHAR(NOW() AT TIME ZONE 'UTC', 'YYYY-MM');
BEGIN
  SELECT * INTO v_match FROM public.matches WHERE id = p_match_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Match % not found', p_match_id;
  END IF;

  -- Idempotency guard: never apply Elo or stats twice for the same match
  IF v_match.rating_applied THEN
    RETURN FALSE;
  END IF;

  UPDATE public.matches
  SET state = p_final_state,
      player1_score = p_player1_score,
      player2_score = p_player2_score,
      winner_id = p_winner_id,
      is_draw = p_is_draw,
      abandonment_reason = p_abandonment_reason,
      rating_applied = TRUE,
      completed_at = NOW()
  WHERE id = p_match_id;

  SELECT rating INTO v_p1_rating_before FROM public.player_ratings WHERE player_id = v_match.player1_id FOR UPDATE;
  SELECT rating INTO v_p2_rating_before FROM public.player_ratings WHERE player_id = v_match.player2_id FOR UPDATE;

  UPDATE public.player_ratings
  SET rating = p_p1_rating_after,
      weekly_score = CASE WHEN weekly_period_key = v_week_key THEN weekly_score + p_player1_score ELSE p_player1_score END,
      monthly_score = CASE WHEN monthly_period_key = v_month_key THEN monthly_score + p_player1_score ELSE p_player1_score END,
      weekly_period_key = v_week_key,
      monthly_period_key = v_month_key,
      updated_at = NOW()
  WHERE player_id = v_match.player1_id;

  UPDATE public.player_ratings
  SET rating = p_p2_rating_after,
      weekly_score = CASE WHEN weekly_period_key = v_week_key THEN weekly_score + p_player2_score ELSE p_player2_score END,
      monthly_score = CASE WHEN monthly_period_key = v_month_key THEN monthly_score + p_player2_score ELSE p_player2_score END,
      weekly_period_key = v_week_key,
      monthly_period_key = v_month_key,
      updated_at = NOW()
  WHERE player_id = v_match.player2_id;

  INSERT INTO public.rating_history (player_id, match_id, rating_before, rating_after, delta)
  VALUES
    (v_match.player1_id, p_match_id, v_p1_rating_before, p_p1_rating_after, p_p1_delta),
    (v_match.player2_id, p_match_id, v_p2_rating_before, p_p2_rating_after, p_p2_delta);

  -- Update player1 stats
  UPDATE public.player_stats
  SET total_matches = total_matches + 1,
      wins = wins + CASE WHEN p_winner_id = v_match.player1_id THEN 1 ELSE 0 END,
      losses = losses + CASE WHEN NOT p_is_draw AND p_winner_id IS NOT NULL AND p_winner_id <> v_match.player1_id THEN 1 ELSE 0 END,
      draws = draws + CASE WHEN p_is_draw THEN 1 ELSE 0 END,
      highest_score = GREATEST(highest_score, p_player1_score),
      current_win_streak = CASE
        WHEN p_winner_id = v_match.player1_id THEN current_win_streak + 1
        ELSE 0
      END,
      best_win_streak = GREATEST(
        best_win_streak,
        CASE WHEN p_winner_id = v_match.player1_id THEN current_win_streak + 1 ELSE best_win_streak END
      ),
      flag_roulette_matches = flag_roulette_matches + CASE WHEN v_match.mode = 'FLAG_ROULETTE' THEN 1 ELSE 0 END,
      country_hangman_matches = country_hangman_matches + CASE WHEN v_match.mode = 'COUNTRY_HANGMAN' THEN 1 ELSE 0 END,
      border_battle_matches = border_battle_matches + CASE WHEN v_match.mode = 'BORDER_BATTLE' THEN 1 ELSE 0 END,
      updated_at = NOW()
  WHERE player_id = v_match.player1_id;

  -- Update player2 stats
  UPDATE public.player_stats
  SET total_matches = total_matches + 1,
      wins = wins + CASE WHEN p_winner_id = v_match.player2_id THEN 1 ELSE 0 END,
      losses = losses + CASE WHEN NOT p_is_draw AND p_winner_id IS NOT NULL AND p_winner_id <> v_match.player2_id THEN 1 ELSE 0 END,
      draws = draws + CASE WHEN p_is_draw THEN 1 ELSE 0 END,
      highest_score = GREATEST(highest_score, p_player2_score),
      current_win_streak = CASE
        WHEN p_winner_id = v_match.player2_id THEN current_win_streak + 1
        ELSE 0
      END,
      best_win_streak = GREATEST(
        best_win_streak,
        CASE WHEN p_winner_id = v_match.player2_id THEN current_win_streak + 1 ELSE best_win_streak END
      ),
      flag_roulette_matches = flag_roulette_matches + CASE WHEN v_match.mode = 'FLAG_ROULETTE' THEN 1 ELSE 0 END,
      country_hangman_matches = country_hangman_matches + CASE WHEN v_match.mode = 'COUNTRY_HANGMAN' THEN 1 ELSE 0 END,
      border_battle_matches = border_battle_matches + CASE WHEN v_match.mode = 'BORDER_BATTLE' THEN 1 ELSE 0 END,
      updated_at = NOW()
  WHERE player_id = v_match.player2_id;

  RETURN TRUE;
END;
$$;
