-- Phase B, part 1: columns, shared helpers, derived balances and the activity feed.
-- Design: docs/BACKEND_ARCHITECTURE.md. Deletes no data.
--
-- Functions report refusals the app must tell apart with a stable word in DETAIL, for example
-- 'unsettled_balance'. apps/mobile/src/services/errors.ts turns each one into a message.

-- ---------------------------------------------------------------------------
-- Columns
-- ---------------------------------------------------------------------------
ALTER TABLE "public"."groups"
  ADD COLUMN "group_type" "text" NOT NULL DEFAULT 'other',
  ADD COLUMN "archived_at" timestamp with time zone,
  ADD COLUMN "client_request_id" "uuid",
  ADD COLUMN "client_request_hash" "text",
  ADD CONSTRAINT "groups_group_type_check"
    CHECK ("group_type" IN ('trip', 'home', 'couple', 'friends', 'family', 'other'));
CREATE UNIQUE INDEX "groups_client_request_key"
  ON "public"."groups" ("created_by", "client_request_id")
  WHERE "client_request_id" IS NOT NULL;

-- When someone left or was removed. Cleared if they join again.
ALTER TABLE "public"."group_members" ADD COLUMN "ended_at" timestamp with time zone;

-- What the user typed, so an edit form can show it again: hundredths of a percent for percentage
-- splits, the number of shares for share splits, NULL for equal and exact splits.
ALTER TABLE "public"."expense_splits"
  ADD COLUMN "input_value" integer,
  ADD CONSTRAINT "expense_splits_input_value_check" CHECK ("input_value" >= 0);

-- Other members' devices load this address.
ALTER TABLE "public"."profiles"
  ADD CONSTRAINT "profiles_avatar_url_check"
    CHECK ("avatar_url" ~ '^https://' AND char_length("avatar_url") <= 2048) NOT VALID;

-- An address the check above refuses must not block sign-up.
CREATE OR REPLACE FUNCTION "public"."handle_new_auth_user"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_name text;
  v_avatar_url text;
BEGIN
  v_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
    nullif(split_part(coalesce(new.email, new.phone, 'Chillar user'), '@', 1), ''),
    'Chillar user'
  );
  v_avatar_url := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'avatar_url'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'picture'), '')
  );
  IF v_avatar_url !~ '^https://' OR char_length(v_avatar_url) > 2048 THEN
    v_avatar_url := NULL;
  END IF;

  INSERT INTO public.profiles (id, full_name, avatar_url, phone)
  VALUES (new.id, trim(left(v_name, 80)), v_avatar_url, new.phone)
  ON CONFLICT (id) DO NOTHING;
  RETURN new;
END;
$$;

ALTER TABLE "public"."activity_events"
  DROP CONSTRAINT "activity_events_event_type_check",
  ADD CONSTRAINT "activity_events_event_type_check" CHECK ("event_type" IN (
    'group_created', 'group_archived', 'group_unarchived',
    'member_joined', 'member_left', 'member_removed', 'member_role_changed',
    'expense_created', 'expense_updated', 'expense_voided',
    'payment_recorded', 'payment_confirmed', 'payment_rejected', 'payment_cancelled'
  ));

-- ---------------------------------------------------------------------------
-- Indexes for newest-first pages
-- ---------------------------------------------------------------------------
CREATE INDEX "activity_events_group_id_idx" ON "public"."activity_events" ("group_id", "id" DESC);
DROP INDEX "public"."activity_events_group_created_idx";
-- Also serves reads that include voided expenses, which the partial index could not.
CREATE INDEX "expenses_group_page_idx" ON "public"."expenses" ("group_id", "created_at" DESC, "id" DESC);
DROP INDEX "public"."expenses_group_created_idx";
CREATE INDEX "payments_group_page_idx" ON "public"."payments" ("group_id", "created_at" DESC, "id" DESC);
DROP INDEX "public"."payments_group_created_idx";

-- ---------------------------------------------------------------------------
-- Membership checks
-- These could be asked about any person in any group. They now answer only about the caller, or
-- about people in a group the caller belongs to.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION "public"."is_active_group_member"("p_group_id" "uuid", "p_user_id" "uuid" DEFAULT "auth"."uid"()) RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.group_members gm
    WHERE gm.group_id = p_group_id AND gm.user_id = p_user_id AND gm.status = 'active'
  ) AND (p_user_id = auth.uid() OR EXISTS (
    SELECT 1 FROM public.group_members me
    WHERE me.group_id = p_group_id AND me.user_id = auth.uid() AND me.status = 'active'
  ));
$$;

CREATE OR REPLACE FUNCTION "public"."is_group_admin"("p_group_id" "uuid", "p_user_id" "uuid" DEFAULT "auth"."uid"()) RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  SELECT public.is_active_group_member(p_group_id, p_user_id) AND EXISTS (
    SELECT 1 FROM public.group_members gm
    WHERE gm.group_id = p_group_id AND gm.user_id = p_user_id AND gm.role = 'admin'
  );
$$;

CREATE OR REPLACE FUNCTION "public"."can_manage_expense"("p_expense_id" "uuid", "p_user_id" "uuid" DEFAULT "auth"."uid"()) RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.expenses e
    WHERE e.id = p_expense_id
      AND public.is_active_group_member(e.group_id, p_user_id)
      AND (e.created_by = p_user_id OR public.is_group_admin(e.group_id, p_user_id))
  );
$$;

-- Old expenses and payments still need the names of people who have since left.
CREATE OR REPLACE FUNCTION "public"."can_view_profile"("p_profile_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  SELECT p_profile_id = auth.uid() OR EXISTS (
    SELECT 1
    FROM public.group_members mine
    JOIN public.group_members theirs ON theirs.group_id = mine.group_id AND theirs.user_id = p_profile_id
    WHERE mine.user_id = auth.uid() AND mine.status = 'active'
  );
$$;

-- Everyone in a group could read each other's phone number.
REVOKE SELECT ON TABLE "public"."profiles" FROM "authenticated";
GRANT SELECT ("id", "full_name", "avatar_url", "created_at", "updated_at") ON TABLE "public"."profiles" TO "authenticated";

-- ---------------------------------------------------------------------------
-- Every change to a group's members or money locks the group row first. Money takes a shared lock,
-- so expenses do not wait for each other. Membership changes and archiving take an exclusive one:
-- nobody can be charged between the check that they are settled and the moment they leave.
-- ---------------------------------------------------------------------------
CREATE FUNCTION "public"."lock_group"(
  "p_group_id" "uuid",
  "p_exclusive" boolean DEFAULT false,
  "p_allow_archived" boolean DEFAULT false
) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_archived_at timestamptz;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING errcode = '28000';
  END IF;

  IF p_exclusive THEN
    SELECT archived_at INTO v_archived_at FROM public.groups WHERE id = p_group_id FOR UPDATE;
  ELSE
    SELECT archived_at INTO v_archived_at FROM public.groups WHERE id = p_group_id FOR SHARE;
  END IF;

  IF NOT public.is_active_group_member(p_group_id, auth.uid()) THEN
    RAISE EXCEPTION 'You are not an active member of this group' USING errcode = '42501', detail = 'not_member';
  END IF;

  IF v_archived_at IS NOT NULL AND NOT p_allow_archived THEN
    RAISE EXCEPTION 'This group is archived' USING errcode = 'P0001', detail = 'group_archived';
  END IF;
END;
$$;

CREATE FUNCTION "public"."lock_group_as_admin"(
  "p_group_id" "uuid",
  "p_exclusive" boolean DEFAULT false,
  "p_allow_archived" boolean DEFAULT false
) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
BEGIN
  PERFORM public.lock_group(p_group_id, p_exclusive, p_allow_archived);
  IF NOT public.is_group_admin(p_group_id, auth.uid()) THEN
    RAISE EXCEPTION 'Only a group admin can do this' USING errcode = '42501', detail = 'not_admin';
  END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- Balances. Derived on every call and never stored. Positive means the person is owed money.
-- The same rules as calculateBalances and applyConfirmedSettlements in @chillar/core; a test
-- compares the two on generated data.
-- ---------------------------------------------------------------------------
CREATE FUNCTION "public"."derive_group_balances"("p_group_id" "uuid")
RETURNS TABLE("user_id" "uuid", "balance_paise" bigint)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  SELECT entry.user_id, sum(entry.amount)::bigint
  FROM (
    SELECT p.user_id, p.amount_paid_paise AS amount
    FROM public.expense_payers p JOIN public.expenses e ON e.id = p.expense_id
    WHERE e.group_id = p_group_id AND e.voided_at IS NULL
    UNION ALL
    SELECT s.user_id, -s.share_amount_paise
    FROM public.expense_splits s JOIN public.expenses e ON e.id = s.expense_id
    WHERE e.group_id = p_group_id AND e.voided_at IS NULL
    UNION ALL
    SELECT from_user_id, amount_paise FROM public.payments
    WHERE group_id = p_group_id AND status = 'confirmed'
    UNION ALL
    SELECT to_user_id, -amount_paise FROM public.payments
    WHERE group_id = p_group_id AND status = 'confirmed'
  ) entry
  GROUP BY entry.user_id;
$$;

-- Everyone who has ever been in the group, including people whose balance is zero.
CREATE FUNCTION "public"."get_group_balances"("p_group_id" "uuid")
RETURNS TABLE("user_id" "uuid", "balance_paise" bigint)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
BEGIN
  IF NOT public.is_active_group_member(p_group_id, auth.uid()) THEN
    RAISE EXCEPTION 'You are not an active member of this group' USING errcode = '42501', detail = 'not_member';
  END IF;
  RETURN QUERY
    SELECT gm.user_id, coalesce(b.balance_paise, 0)
    FROM public.group_members gm
    LEFT JOIN public.derive_group_balances(p_group_id) b ON b.user_id = gm.user_id
    WHERE gm.group_id = p_group_id
    ORDER BY gm.user_id;
END;
$$;

-- One row for each group the caller is active in: everything a list of groups shows, in one request.
CREATE FUNCTION "public"."get_group_overviews"()
RETURNS TABLE(
  "group_id" "uuid",
  "name" "text",
  "description" "text",
  "group_type" "text",
  "created_at" timestamp with time zone,
  "archived_at" timestamp with time zone,
  "role" "text",
  "member_count" integer,
  "balance_paise" bigint,
  "payments_to_confirm" integer,
  "last_activity_at" timestamp with time zone
)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  WITH mine AS (
    SELECT entry.group_id, sum(entry.amount)::bigint AS balance
    FROM (
      SELECT e.group_id, p.amount_paid_paise AS amount
      FROM public.expense_payers p JOIN public.expenses e ON e.id = p.expense_id
      WHERE p.user_id = auth.uid() AND e.voided_at IS NULL
      UNION ALL
      SELECT e.group_id, -s.share_amount_paise
      FROM public.expense_splits s JOIN public.expenses e ON e.id = s.expense_id
      WHERE s.user_id = auth.uid() AND e.voided_at IS NULL
      UNION ALL
      SELECT p.group_id, p.amount_paise FROM public.payments p
      WHERE p.from_user_id = auth.uid() AND p.status = 'confirmed'
      UNION ALL
      SELECT p.group_id, -p.amount_paise FROM public.payments p
      WHERE p.to_user_id = auth.uid() AND p.status = 'confirmed'
    ) entry
    GROUP BY entry.group_id
  )
  SELECT
    gm.group_id,
    g.name,
    g.description,
    g.group_type,
    g.created_at,
    g.archived_at,
    gm.role,
    (SELECT count(*)::integer FROM public.group_members m WHERE m.group_id = gm.group_id AND m.status = 'active'),
    coalesce(mine.balance, 0),
    (SELECT count(*)::integer FROM public.payments p
     WHERE p.group_id = gm.group_id AND p.to_user_id = auth.uid() AND p.status = 'pending'),
    (SELECT a.created_at FROM public.activity_events a WHERE a.group_id = gm.group_id ORDER BY a.id DESC LIMIT 1)
  FROM public.group_members gm
  JOIN public.groups g ON g.id = gm.group_id
  LEFT JOIN mine ON mine.group_id = gm.group_id
  WHERE gm.user_id = auth.uid() AND gm.status = 'active'
  ORDER BY gm.group_id;
$$;

-- Refuses unless the person has a zero balance and no payment waiting for an answer.
-- Without a person, checks everyone in the group.
CREATE FUNCTION "public"."require_settled"("p_group_id" "uuid", "p_user_id" "uuid" DEFAULT NULL) RETURNS "void"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.derive_group_balances(p_group_id) b
    WHERE b.balance_paise <> 0 AND (p_user_id IS NULL OR b.user_id = p_user_id)
  ) THEN
    RAISE EXCEPTION 'Balances must be settled first' USING errcode = 'P0001', detail = 'unsettled_balance';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.payments p
    WHERE p.group_id = p_group_id AND p.status = 'pending'
      AND (p_user_id IS NULL OR p_user_id IN (p.from_user_id, p.to_user_id))
  ) THEN
    RAISE EXCEPTION 'A payment is still waiting for an answer' USING errcode = 'P0001', detail = 'pending_payments';
  END IF;
END;
$$;

-- ---------------------------------------------------------------------------
-- Activity feed: one group, or every group the caller is active in. Newest first.
-- "Subject" is the other person involved: the member who was removed, or the other side of a payment.
-- ---------------------------------------------------------------------------
CREATE FUNCTION "public"."get_activity"(
  "p_group_id" "uuid" DEFAULT NULL,
  "p_before_id" bigint DEFAULT NULL,
  "p_limit" integer DEFAULT 20
)
RETURNS TABLE(
  "id" bigint,
  "group_id" "uuid",
  "group_name" "text",
  "event_type" "text",
  "entity_id" "uuid",
  "metadata" "jsonb",
  "created_at" timestamp with time zone,
  "actor_id" "uuid",
  "actor_name" "text",
  "actor_avatar_url" "text",
  "subject_id" "uuid",
  "subject_name" "text"
)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
#variable_conflict use_column
DECLARE
  -- 101 lets a caller with pages of 100 see whether another page exists.
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 101);
BEGIN
  IF p_group_id IS NOT NULL AND NOT public.is_active_group_member(p_group_id, auth.uid()) THEN
    RAISE EXCEPTION 'You are not an active member of this group' USING errcode = '42501', detail = 'not_member';
  END IF;
  RETURN QUERY
    SELECT
      event.id, event.group_id, g.name, event.event_type, event.entity_id, event.metadata, event.created_at,
      event.actor_id, actor.full_name, actor.avatar_url,
      subject.id, subject.full_name
    FROM public.group_members gm
    JOIN public.groups g ON g.id = gm.group_id
    -- Reading only the newest few of each group keeps this fast however long the history is.
    CROSS JOIN LATERAL (
      SELECT a.* FROM public.activity_events a
      WHERE a.group_id = gm.group_id AND (p_before_id IS NULL OR a.id < p_before_id)
      ORDER BY a.id DESC
      LIMIT v_limit
    ) event
    LEFT JOIN public.profiles actor ON actor.id = event.actor_id
    LEFT JOIN public.profiles subject ON subject.id = CASE
      WHEN event.event_type LIKE 'member%' THEN event.entity_id
      WHEN event.event_type LIKE 'payment%' THEN
        CASE WHEN (event.metadata ->> 'from_user_id')::uuid = event.actor_id
          THEN (event.metadata ->> 'to_user_id')::uuid
          ELSE (event.metadata ->> 'from_user_id')::uuid
        END
    END
    WHERE gm.user_id = auth.uid() AND gm.status = 'active'
      AND (p_group_id IS NULL OR gm.group_id = p_group_id)
    ORDER BY event.id DESC
    LIMIT v_limit;
END;
$$;

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------
-- Used only inside other functions.
REVOKE ALL ON FUNCTION
  "public"."lock_group"("uuid", boolean, boolean),
  "public"."lock_group_as_admin"("uuid", boolean, boolean),
  "public"."derive_group_balances"("uuid"),
  "public"."require_settled"("uuid", "uuid")
FROM PUBLIC, "anon", "authenticated";

REVOKE ALL ON FUNCTION
  "public"."get_group_balances"("uuid"),
  "public"."get_group_overviews"(),
  "public"."get_activity"("uuid", bigint, integer)
FROM PUBLIC, "anon";
GRANT EXECUTE ON FUNCTION
  "public"."get_group_balances"("uuid"),
  "public"."get_group_overviews"(),
  "public"."get_activity"("uuid", bigint, integer)
TO "authenticated";
