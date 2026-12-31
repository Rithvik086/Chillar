-- One invitation link can let several people in, up to a limit its creator chooses. Each account can
-- use a link once: someone who joined with it and then left needs a new one. Deletes no data.

CREATE TABLE "public"."group_invite_uses" (
  "invite_id" "uuid" NOT NULL REFERENCES "public"."group_invites"("id") ON DELETE CASCADE,
  "user_id" "uuid" NOT NULL REFERENCES "public"."profiles"("id") ON DELETE CASCADE,
  "used_at" timestamp with time zone NOT NULL DEFAULT "now"(),
  PRIMARY KEY ("invite_id", "user_id")
);
-- Only the functions below read or write it.
ALTER TABLE "public"."group_invite_uses" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "public"."group_invite_uses" FROM "anon", "authenticated";

-- Without p_max_uses a link still lets one person in, which is what older versions of the app say.
DROP FUNCTION "public"."create_group_invite"("uuid", integer);
CREATE FUNCTION "public"."create_group_invite"(
  "p_group_id" "uuid",
  "p_expires_in_hours" integer DEFAULT 168,
  "p_max_uses" integer DEFAULT 1
)
RETURNS TABLE("invite_id" "uuid", "token" "text", "expires_at" timestamp with time zone)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
#variable_conflict use_column
DECLARE
  v_token text;
BEGIN
  PERFORM public.lock_group_as_admin(p_group_id);
  IF p_expires_in_hours IS NULL OR p_expires_in_hours NOT BETWEEN 1 AND 720 THEN
    RAISE EXCEPTION 'An invitation must expire within 1-720 hours' USING errcode = '22023';
  END IF;
  IF p_max_uses IS NULL OR p_max_uses NOT BETWEEN 1 AND 20 THEN
    RAISE EXCEPTION 'An invitation can let 1-20 people in' USING errcode = '22023';
  END IF;
  -- 192 bits taken from two random UUIDs (244 random bits), in URL-safe base64.
  v_token := translate(
    encode(substr(sha256(uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid())), 1, 24), 'base64'),
    '+/', '-_'
  );
  RETURN QUERY
    INSERT INTO public.group_invites (group_id, created_by, token_hash, expires_at, max_uses)
    VALUES (p_group_id, auth.uid(), encode(sha256(convert_to(v_token, 'UTF8')), 'hex'),
      now() + make_interval(hours => p_expires_in_hours), p_max_uses)
    RETURNING id, v_token, expires_at;
END;
$$;
REVOKE ALL ON FUNCTION "public"."create_group_invite"("uuid", integer, integer) FROM PUBLIC, "anon";
GRANT EXECUTE ON FUNCTION "public"."create_group_invite"("uuid", integer, integer) TO "authenticated";

CREATE OR REPLACE FUNCTION "public"."require_usable_invite"("p_invite" "public"."group_invites") RETURNS "void"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
BEGIN
  -- Someone who was removed needs an invitation made after that, not one left over from before.
  IF EXISTS (
    SELECT 1 FROM public.group_members
    WHERE group_id = p_invite.group_id AND user_id = auth.uid()
      AND status = 'removed' AND ended_at >= p_invite.created_at
  ) THEN
    RAISE EXCEPTION 'You were removed from this group' USING errcode = '42501', detail = 'invite_removed_member';
  END IF;
  IF EXISTS (SELECT 1 FROM public.group_invite_uses WHERE invite_id = p_invite.id AND user_id = auth.uid()) THEN
    RAISE EXCEPTION 'You have already used this invitation' USING errcode = 'P0001', detail = 'invite_already_yours';
  END IF;
  IF p_invite.uses_count >= p_invite.max_uses THEN
    RAISE EXCEPTION 'This invitation has already been used' USING errcode = 'P0001', detail = 'invite_used';
  END IF;
  IF p_invite.revoked_at IS NOT NULL THEN
    RAISE EXCEPTION 'This invitation was revoked' USING errcode = 'P0001', detail = 'invite_revoked';
  END IF;
  IF p_invite.expires_at <= now() THEN
    RAISE EXCEPTION 'This invitation has expired' USING errcode = 'P0001', detail = 'invite_expired';
  END IF;
  IF EXISTS (SELECT 1 FROM public.groups WHERE id = p_invite.group_id AND archived_at IS NOT NULL) THEN
    RAISE EXCEPTION 'This group is archived' USING errcode = 'P0001', detail = 'group_archived';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION "public"."accept_group_invite"("p_token" "text") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_invite public.group_invites%ROWTYPE;
  v_hash text := encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING errcode = '28000';
  END IF;

  -- Everything locks the group before the invitation, so two requests cannot block each other.
  PERFORM 1 FROM public.groups
  WHERE id = (SELECT group_id FROM public.group_invites WHERE token_hash = v_hash)
  FOR UPDATE;
  SELECT * INTO v_invite FROM public.group_invites WHERE token_hash = v_hash FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invitation not found' USING errcode = 'P0002', detail = 'invite_invalid';
  END IF;

  -- Already a member, or retrying after joining: succeed without counting another use.
  IF public.is_active_group_member(v_invite.group_id, auth.uid()) THEN
    RETURN v_invite.group_id;
  END IF;
  PERFORM public.require_usable_invite(v_invite);
  IF (SELECT count(*) FROM public.group_members WHERE group_id = v_invite.group_id AND status = 'active') >= 20 THEN
    RAISE EXCEPTION 'This group has reached the maximum of 20 active members'
      USING errcode = '23514', detail = 'group_full';
  END IF;

  INSERT INTO public.group_members (group_id, user_id, role, status)
  VALUES (v_invite.group_id, auth.uid(), 'member', 'active')
  ON CONFLICT (group_id, user_id)
  DO UPDATE SET status = 'active', role = 'member', joined_at = now(), ended_at = NULL;
  INSERT INTO public.group_invite_uses (invite_id, user_id) VALUES (v_invite.id, auth.uid());
  UPDATE public.group_invites SET uses_count = uses_count + 1 WHERE id = v_invite.id;
  INSERT INTO public.activity_events (group_id, actor_id, event_type, entity_id)
  VALUES (v_invite.group_id, auth.uid(), 'member_joined', auth.uid());
  RETURN v_invite.group_id;
END;
$$;
