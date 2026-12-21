-- =============================================================================
-- Country Clash - Migration 004: Emote Deck, Favourites & Mute Preferences
-- =============================================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS equipped_emotes JSONB NOT NULL DEFAULT '["geography_exe_stopped","geography_genius","cant_stop_laughing","how_did_you_know","suspicious_globe","geography_tears","respect","good_game"]'::jsonb,
  ADD COLUMN IF NOT EXISTS favorite_emotes JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS mute_emotes BOOLEAN NOT NULL DEFAULT FALSE;
