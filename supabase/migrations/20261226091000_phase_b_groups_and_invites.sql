-- Phase B, part 2: groups, membership and invitations.
-- Product rules, decided 25 December 2026:
--   * Nobody leaves or is removed with an unsettled balance or a pending payment.
--   * When the last admin leaves, the member who has been there longest becomes admin.
--   * Each invitation lets one person in. Only admins create them.
--   * Admins can archive a settled group, which makes it read-only, and undo it.

-- ---------------------------------------------------------------------------
-- Groups
-- ---------------------------------------------------------------------------
CREATE FUNCTION "public"."require_valid_group"("p_name" "text", "p_description" "text", "p_group_type" "text") RETURNS "void"
    LANGUAGE "plpgsql" IMMUTABLE
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
BEGIN
  IF p_name IS NULL OR char_length(trim(p_name)) NOT BETWEEN 1 AND 60 THEN
    RAISE EXCEPTION 'Group name must contain 1-60 characters' USING errcode = '22023';
  END IF;
  IF char_length(trim(p_description)) > 200 THEN
    RAISE EXCEPTION 'Group description cannot exceed 200 characters' USING errcode = '22023';
  END IF;
  IF p_group_type IS NULL OR p_group_type NOT IN ('trip', 'home', 'couple', 'friends', 'family', 'other') THEN
    RAISE EXCEPTION 'Invalid group type' USING errcode = '22023';
  END IF;
END;
$$;

DROP FUNCTION "public"."create_group"("text", "text");
CREATE FUNCTION "public"."create_group"(
  "p_name" "text",
  "p_description" "text" DEFAULT NULL,
  "p_group_type" "text" DEFAULT 'other',
  "p_client_request_id" "uuid" DEFAULT NULL
) RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    SET "row_security" TO 'off'
    AS $$
DECLARE
  v_group_id uuid;
  v_request_hash text;
  v_existing public.groups%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING errcode = '28000';
  END IF;
  PERFORM public.require_valid_group(p_name, p_description, p_group_type);

  -- A retry with the same request ID returns the group the first attempt created.
  IF p_client_request_id IS NOT NULL THEN
    v_request_hash := md5(jsonb_build_array(trim(p_name), trim(p_description), p_group_type)::text);
    PERFORM pg_advisory_xact_lock(hashtextextended(auth.uid()::text || p_client_request_id::text, 0));
    SELECT * INTO v_existing FROM public.groups
    WHERE created_by = auth.uid() AND client_request_id = p_client_request_id;
    IF FOUND THEN
      IF v_existing.client_request_hash IS DISTINCT FROM v_request_hash THEN
        RAISE EXCEPTION 'This request ID was already used for a different group'
          USING errcode = '22023', detail = 'request_reused';
      END IF;
      RETURN v_existing.id;
    END IF;
  END IF;

  -- The groups_add_creator trigger adds the creator as an admin in the same transaction.
  INSERT INTO public.groups (name, description, currency, created_by, group_type, client_request_id, client_request_hash)
  VALUES (trim(p_name), nullif(trim(p_description), ''), 'INR', auth.uid(), p_group_type, p_client_request_id, v_request_hash)
  RETURNING id INTO v_group_id;

  INSERT INTO public.activity_events (group_id, actor_id, event_type, entity_id, metadata)
  VALUES (v_group_id, auth.uid(), 'group_created', v_group_id, jsonb_build_object('name', trim(p_name)));
  RETURN v_group_id;
END;
$$;

CREATE FUNCTION "public"."update_group"(
  "p_group_id" "uuid",
  "p_name" "text",
  "p_description" "text",
  "p_group_type" "text"
) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
BEGIN
  PERFORM public.lock_group_as_admin(p_group_id, true);
  PERFORM public.require_valid_group(p_name, p_description, p_group_type);
  UPDATE public.groups
  SET name = trim(p_name), description = nullif(trim(p_description), ''), group_type = p_group_type
  WHERE id = p_group_id;
END;
$$;

CREATE FUNCTION "public"."set_group_archived"("p_group_id" "uuid", "p_archived" boolean) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
BEGIN
  PERFORM public.lock_group_as_admin(p_group_id, true, true);
  IF p_archived IS NULL THEN
    RAISE EXCEPTION 'Archived must be true or false' USING errcode = '22023';
  END IF;
  IF p_archived THEN
    PERFORM public.require_settled(p_group_id);
  END IF;
  -- Changes nothing, and records nothing, when a request is repeated.
  UPDATE public.groups
  SET archived_at = CASE WHEN p_archived THEN now() END
  WHERE id = p_group_id AND (archived_at IS NOT NULL) <> p_archived;
  IF FOUND THEN
    INSERT INTO public.activity_events (group_id, actor_id, event_type, entity_id)
    VALUES (p_group_id, auth.uid(), CASE WHEN p_archived THEN 'group_archived' ELSE 'group_unarchived' END, p_group_id);
  END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- Membership. Rows are never deleted: expenses and payments refer to former members.
-- ---------------------------------------------------------------------------
CREATE FUNCTION "public"."leave_group"("p_group_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_status text;
  v_successor uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING errcode = '28000';
  END IF;
  PERFORM 1 FROM public.groups WHERE id = p_group_id FOR UPDATE;
  SELECT status INTO v_status FROM public.group_members
  WHERE group_id = p_group_id AND user_id = auth.uid();
  IF v_status = 'left' THEN
    RETURN; -- A retry after an earlier attempt succeeded.
  END IF;
  IF v_status IS DISTINCT FROM 'active' THEN
    RAISE EXCEPTION 'You are not an active member of this group' USING errcode = '42501', detail = 'not_member';
  END IF;

  PERFORM public.require_settled(p_group_id, auth.uid());
  UPDATE public.group_members SET status = 'left', ended_at = now()
  WHERE group_id = p_group_id AND user_id = auth.uid();
  INSERT INTO public.activity_events (group_id, actor_id, event_type, entity_id)
  VALUES (p_group_id, auth.uid(), 'member_left', auth.uid());

  IF NOT EXISTS (
    SELECT 1 FROM public.group_members
    WHERE group_id = p_group_id AND status = 'active' AND role = 'admin'
  ) THEN
    UPDATE public.group_members SET role = 'admin'
    WHERE id = (
      SELECT id FROM public.group_members
      WHERE group_id = p_group_id AND status = 'active'
      ORDER BY joined_at, id
      LIMIT 1
    )
    RETURNING user_id INTO v_successor;
    IF FOUND THEN
      INSERT INTO public.activity_events (group_id, actor_id, event_type, entity_id, metadata)
      VALUES (p_group_id, auth.uid(), 'member_role_changed', v_successor,
        jsonb_build_object('role', 'admin', 'automatic', true));
    END IF;
  END IF;
END;
$$;

CREATE FUNCTION "public"."remove_group_member"("p_group_id" "uuid", "p_user_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_status text;
BEGIN
  PERFORM public.lock_group_as_admin(p_group_id, true);
  IF p_user_id = auth.uid() THEN
    RAISE EXCEPTION 'Leave the group instead of removing yourself' USING errcode = '22023';
  END IF;
  SELECT status INTO v_status FROM public.group_members
  WHERE group_id = p_group_id AND user_id = p_user_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Member not found' USING errcode = 'P0002', detail = 'member_not_found';
  END IF;
  IF v_status <> 'active' THEN
    RETURN; -- Already gone: a retry, or they left in the meantime.
  END IF;

  PERFORM public.require_settled(p_group_id, p_user_id);
  UPDATE public.group_members SET status = 'removed', ended_at = now()
  WHERE group_id = p_group_id AND user_id = p_user_id;
  INSERT INTO public.activity_events (group_id, actor_id, event_type, entity_id)
  VALUES (p_group_id, auth.uid(), 'member_removed', p_user_id);
END;
$$;

CREATE FUNCTION "public"."set_group_member_role"("p_group_id" "uuid", "p_user_id" "uuid", "p_role" "text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_role text;
BEGIN
  PERFORM public.lock_group_as_admin(p_group_id, true);
  IF p_role IS NULL OR p_role NOT IN ('admin', 'member') THEN
    RAISE EXCEPTION 'Invalid role' USING errcode = '22023';
  END IF;
  SELECT role INTO v_role FROM public.group_members
  WHERE group_id = p_group_id AND user_id = p_user_id AND status = 'active';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Member not found' USING errcode = 'P0002', detail = 'member_not_found';
  END IF;
  IF v_role = p_role THEN
    RETURN;
  END IF;
  IF p_role = 'member' AND NOT EXISTS (
    SELECT 1 FROM public.group_members
    WHERE group_id = p_group_id AND status = 'active' AND role = 'admin' AND user_id <> p_user_id
  ) THEN
    RAISE EXCEPTION 'A group needs at least one admin' USING errcode = 'P0001', detail = 'last_admin';
  END IF;

  UPDATE public.group_members SET role = p_role
  WHERE group_id = p_group_id AND user_id = p_user_id;
  INSERT INTO public.activity_events (group_id, actor_id, event_type, entity_id, metadata)
  VALUES (p_group_id, auth.uid(), 'member_role_changed', p_user_id, jsonb_build_object('role', p_role));
END;
$$;

-- ---------------------------------------------------------------------------
-- Invitations
-- The token is generated here, returned once and stored only as a SHA-256 hash.
-- ---------------------------------------------------------------------------
CREATE FUNCTION "public"."create_group_invite"("p_group_id" "uuid", "p_expires_in_hours" integer DEFAULT 168)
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
  -- 192 bits taken from two random UUIDs (244 random bits), in URL-safe base64.
  v_token := translate(
    encode(substr(sha256(uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid())), 1, 24), 'base64'),
    '+/', '-_'
  );
  RETURN QUERY
    INSERT INTO public.group_invites (group_id, created_by, token_hash, expires_at, max_uses)
    VALUES (p_group_id, auth.uid(), encode(sha256(convert_to(v_token, 'UTF8')), 'hex'),
      now() + make_interval(hours => p_expires_in_hours), 1)
    RETURNING id, v_token, expires_at;
END;
$$;

CREATE FUNCTION "public"."require_usable_invite"("p_invite" "public"."group_invites") RETURNS "void"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
BEGIN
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
  -- Someone who was removed needs an invitation made after that, not one left over from before.
  IF EXISTS (
    SELECT 1 FROM public.group_members
    WHERE group_id = p_invite.group_id AND user_id = auth.uid()
      AND status = 'removed' AND ended_at >= p_invite.created_at
  ) THEN
    RAISE EXCEPTION 'You were removed from this group' USING errcode = '42501', detail = 'invite_removed_member';
  END IF;
END;
$$;

-- What someone holding an invitation sees before joining. The group ID is given to members only.
CREATE FUNCTION "public"."get_invite_preview"("p_token" "text")
RETURNS TABLE(
  "group_id" "uuid",
  "group_name" "text",
  "group_type" "text",
  "member_count" integer,
  "invited_by_name" "text",
  "expires_at" timestamp with time zone,
  "is_member" boolean
)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
#variable_conflict use_column
DECLARE
  v_invite public.group_invites%ROWTYPE;
  v_is_member boolean;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING errcode = '28000';
  END IF;
  SELECT * INTO v_invite FROM public.group_invites
  WHERE token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invitation not found' USING errcode = 'P0002', detail = 'invite_invalid';
  END IF;
  v_is_member := public.is_active_group_member(v_invite.group_id, auth.uid());
  IF NOT v_is_member THEN
    PERFORM public.require_usable_invite(v_invite);
  END IF;
  RETURN QUERY
    SELECT
      CASE WHEN v_is_member THEN g.id END,
      g.name,
      g.group_type,
      (SELECT count(*)::integer FROM public.group_members m WHERE m.group_id = g.id AND m.status = 'active'),
      p.full_name,
      v_invite.expires_at,
      v_is_member
    FROM public.groups g JOIN public.profiles p ON p.id = v_invite.created_by
    WHERE g.id = v_invite.group_id;
END;
$$;

-- Previously took the stored hash itself, so hashing gave no protection if the table leaked.
DROP FUNCTION "public"."accept_group_invite"("text");
CREATE FUNCTION "public"."accept_group_invite"("p_token" "text") RETURNS "uuid"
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

  -- Already a member, or retrying after joining: succeed without using the invitation up.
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
  UPDATE public.group_invites SET uses_count = uses_count + 1 WHERE id = v_invite.id;
  INSERT INTO public.activity_events (group_id, actor_id, event_type, entity_id)
  VALUES (v_invite.group_id, auth.uid(), 'member_joined', auth.uid());
  RETURN v_invite.group_id;
END;
$$;

CREATE FUNCTION "public"."revoke_group_invite"("p_invite_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_invite public.group_invites%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING errcode = '28000';
  END IF;
  SELECT * INTO v_invite FROM public.group_invites WHERE id = p_invite_id FOR UPDATE;
  IF NOT FOUND OR NOT public.is_group_admin(v_invite.group_id, auth.uid()) THEN
    RAISE EXCEPTION 'Invitation not found' USING errcode = 'P0002', detail = 'invite_invalid';
  END IF;
  IF v_invite.uses_count >= v_invite.max_uses THEN
    RAISE EXCEPTION 'This invitation has already been used' USING errcode = 'P0001', detail = 'invite_used';
  END IF;
  UPDATE public.group_invites SET revoked_at = now() WHERE id = p_invite_id AND revoked_at IS NULL;
END;
$$;

-- Invitations made by someone who is no longer an admin stop working.
CREATE FUNCTION "public"."revoke_invites_of_former_admin"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
BEGIN
  UPDATE public.group_invites SET revoked_at = now()
  WHERE group_id = NEW.group_id AND created_by = NEW.user_id
    AND revoked_at IS NULL AND uses_count < max_uses;
  RETURN NULL;
END;
$$;
CREATE TRIGGER "group_members_revoke_invites" AFTER UPDATE OF "status", "role" ON "public"."group_members"
  FOR EACH ROW
  WHEN (OLD."status" = 'active' AND OLD."role" = 'admin' AND (NEW."status" <> 'active' OR NEW."role" <> 'admin'))
  EXECUTE FUNCTION "public"."revoke_invites_of_former_admin"();

-- ---------------------------------------------------------------------------
-- Privileges: these tables now change only through the functions above. A direct update could skip
-- the balance check, remove the last admin, or bring back a revoked invitation.
-- ---------------------------------------------------------------------------
REVOKE UPDATE ON TABLE "public"."groups", "public"."group_members" FROM "authenticated";
REVOKE SELECT, INSERT, UPDATE ON TABLE "public"."group_invites" FROM "authenticated";
GRANT SELECT ("id", "group_id", "created_by", "expires_at", "max_uses", "uses_count", "revoked_at", "created_at")
  ON TABLE "public"."group_invites" TO "authenticated";
DROP POLICY "groups_update_admin" ON "public"."groups";
DROP POLICY "group_members_update_admin_or_self" ON "public"."group_members";
DROP POLICY "group_invites_insert_admin" ON "public"."group_invites";
DROP POLICY "group_invites_update_admin" ON "public"."group_invites";

REVOKE ALL ON FUNCTION
  "public"."require_valid_group"("text", "text", "text"),
  "public"."require_usable_invite"("public"."group_invites"),
  "public"."revoke_invites_of_former_admin"()
FROM PUBLIC, "anon", "authenticated";

REVOKE ALL ON FUNCTION
  "public"."create_group"("text", "text", "text", "uuid"),
  "public"."update_group"("uuid", "text", "text", "text"),
  "public"."set_group_archived"("uuid", boolean),
  "public"."leave_group"("uuid"),
  "public"."remove_group_member"("uuid", "uuid"),
  "public"."set_group_member_role"("uuid", "uuid", "text"),
  "public"."create_group_invite"("uuid", integer),
  "public"."get_invite_preview"("text"),
  "public"."accept_group_invite"("text"),
  "public"."revoke_group_invite"("uuid")
FROM PUBLIC, "anon";
GRANT EXECUTE ON FUNCTION
  "public"."create_group"("text", "text", "text", "uuid"),
  "public"."update_group"("uuid", "text", "text", "text"),
  "public"."set_group_archived"("uuid", boolean),
  "public"."leave_group"("uuid"),
  "public"."remove_group_member"("uuid", "uuid"),
  "public"."set_group_member_role"("uuid", "uuid", "text"),
  "public"."create_group_invite"("uuid", integer),
  "public"."get_invite_preview"("text"),
  "public"."accept_group_invite"("text"),
  "public"."revoke_group_invite"("uuid")
TO "authenticated";
