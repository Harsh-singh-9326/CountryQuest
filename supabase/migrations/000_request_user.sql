-- Read PostgREST claims without depending on the Supabase auth schema.
CREATE OR REPLACE FUNCTION public.cc_request_user() RETURNS UUID
LANGUAGE sql STABLE AS $$
  SELECT COALESCE(NULLIF(current_setting('request.jwt.claim.sub', true), ''),
    NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid;
$$;
