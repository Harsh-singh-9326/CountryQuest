-- =============================================================================
-- Country Clash - Migration 005: Frictionless Guest Play & Player Country Flags
-- =============================================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS country_iso2 CHAR(2),
  ADD COLUMN IF NOT EXISTS country_iso3 CHAR(3),
  ADD COLUMN IF NOT EXISTS country_name TEXT,
  ADD COLUMN IF NOT EXISTS flag_url TEXT,
  ADD COLUMN IF NOT EXISTS is_guest BOOLEAN NOT NULL DEFAULT FALSE;
