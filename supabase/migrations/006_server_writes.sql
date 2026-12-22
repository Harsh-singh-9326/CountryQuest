-- Changes to profiles, friendships and scores go through the server.
DROP POLICY IF EXISTS profiles_self_update ON public.profiles;
DROP POLICY IF EXISTS friendships_requester_insert ON public.friendships;
DROP POLICY IF EXISTS friendships_participant_update ON public.friendships;
DROP POLICY IF EXISTS friendships_participant_delete ON public.friendships;
ALTER FUNCTION public.finalize_match_transaction(uuid,text,integer,integer,uuid,boolean,text,integer,integer,integer,integer) SECURITY INVOKER;
REVOKE EXECUTE ON FUNCTION public.finalize_match_transaction(uuid,text,integer,integer,uuid,boolean,text,integer,integer,integer,integer) FROM PUBLIC;
CREATE INDEX IF NOT EXISTS rating_history_match ON public.rating_history(match_id);
