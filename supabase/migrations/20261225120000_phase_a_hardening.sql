-- Phase A audit hardening. Findings and rationale: docs/AUDIT_REPORT.md.
-- Adds columns, indexes, constraints and functions, and narrows privileges. Deletes no data.

-- ---------------------------------------------------------------------------
-- Amount ceiling (DB-04)
-- One row above JavaScript's safe integer range makes every client reject the
-- whole group. 100000000000 paise is INR 100 crore; keep it in step with
-- MAX_TRANSACTION_PAISE in @chillar/core.
-- NOT VALID: enforced for new writes without failing on rows that already exist.
-- ---------------------------------------------------------------------------
ALTER TABLE "public"."expenses"
  ADD CONSTRAINT "expenses_amount_paise_max_check" CHECK ("amount_paise" <= 100000000000) NOT VALID;
ALTER TABLE "public"."payments"
  ADD CONSTRAINT "payments_amount_paise_max_check" CHECK ("amount_paise" <= 100000000000) NOT VALID;

-- ---------------------------------------------------------------------------
-- Durable idempotency for expense and payment creation (DB-03)
-- ---------------------------------------------------------------------------
ALTER TABLE "public"."expenses"
  ADD COLUMN "client_request_id" "uuid",
  ADD COLUMN "client_request_hash" "text";
CREATE UNIQUE INDEX "expenses_client_request_key"
  ON "public"."expenses" ("created_by", "client_request_id")
  WHERE "client_request_id" IS NOT NULL;

ALTER TABLE "public"."payments" ADD COLUMN "client_request_id" "uuid";
CREATE UNIQUE INDEX "payments_client_request_key"
  ON "public"."payments" ("created_by", "client_request_id")
  WHERE "client_request_id" IS NOT NULL;

-- Adding a parameter creates an overload, so the old signature is dropped first. The new
-- parameter has a default: existing callers, including create_expense, keep working.
DROP FUNCTION "public"."create_expense_multi"("uuid", "text", bigint, "jsonb", "text", "jsonb", "text");

CREATE OR REPLACE FUNCTION "public"."create_expense_multi"("p_group_id" "uuid", "p_description" "text", "p_amount_paise" bigint, "p_payers" "jsonb", "p_split_type" "text", "p_splits" "jsonb", "p_notes" "text" DEFAULT NULL::"text", "p_client_request_id" "uuid" DEFAULT NULL::"uuid") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $_$
DECLARE
  v_expense_id uuid;
  v_payer_total numeric;
  v_payer_count integer;
  v_split_total numeric;
  v_split_count integer;
  v_request_hash text;
  v_existing public.expenses%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required'
      USING errcode = '28000';
  END IF;

  IF NOT public.is_active_group_member(p_group_id, auth.uid()) THEN
    RAISE EXCEPTION 'You are not an active member of this group'
      USING errcode = '42501';
  END IF;

  -- A retry with the same request ID returns the expense the first attempt created.
  IF p_client_request_id IS NOT NULL THEN
    v_request_hash := md5(jsonb_build_array(
      p_group_id, trim(p_description), p_amount_paise, p_payers, p_split_type, p_splits, p_notes
    )::text);
    PERFORM pg_advisory_xact_lock(
      hashtextextended(auth.uid()::text || p_client_request_id::text, 0)
    );
    SELECT * INTO v_existing
    FROM public.expenses
    WHERE created_by = auth.uid()
      AND client_request_id = p_client_request_id;
    IF FOUND THEN
      IF v_existing.client_request_hash IS DISTINCT FROM v_request_hash THEN
        RAISE EXCEPTION 'This request ID was already used for a different expense'
          USING errcode = '22023';
      END IF;
      RETURN v_existing.id;
    END IF;
  END IF;

  IF p_amount_paise IS NULL OR p_amount_paise <= 0 THEN
    RAISE EXCEPTION 'Expense amount must be positive'
      USING errcode = '22023';
  END IF;

  IF p_description IS NULL
     OR char_length(trim(p_description)) NOT BETWEEN 1 AND 140 THEN
    RAISE EXCEPTION 'Description must contain 1-140 characters'
      USING errcode = '22023';
  END IF;

  IF p_split_type NOT IN ('equal', 'exact', 'percentage', 'shares') THEN
    RAISE EXCEPTION 'Invalid split type'
      USING errcode = '22023';
  END IF;

  IF p_notes IS NOT NULL AND char_length(p_notes) > 2000 THEN
    RAISE EXCEPTION 'Notes cannot exceed 2000 characters'
      USING errcode = '22023';
  END IF;

  -- Validate payer JSON structure.
  IF p_payers IS NULL OR jsonb_typeof(p_payers) <> 'array' THEN
    RAISE EXCEPTION 'Payers must be a JSON array'
      USING errcode = '22023';
  END IF;

  IF jsonb_array_length(p_payers) NOT BETWEEN 1 AND 20 THEN
    RAISE EXCEPTION 'An expense requires 1-20 payers'
      USING errcode = '22023';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_payers) x
    WHERE coalesce(x ->> 'user_id', '')
        !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       OR coalesce(x ->> 'amount_paid_paise', '')
        !~ '^[1-9][0-9]*$'
  ) THEN
    RAISE EXCEPTION 'Each payer requires a valid user ID and positive integer contribution'
      USING errcode = '22023';
  END IF;

  SELECT count(*),
         coalesce(sum((x ->> 'amount_paid_paise')::numeric), 0)
  INTO v_payer_count, v_payer_total
  FROM jsonb_array_elements(p_payers) x;

  IF v_payer_total <> p_amount_paise THEN
    RAISE EXCEPTION 'Payer contributions must equal the expense amount'
      USING errcode = '23514';
  END IF;

  IF (
    SELECT count(DISTINCT (x ->> 'user_id'))
    FROM jsonb_array_elements(p_payers) x
  ) <> v_payer_count THEN
    RAISE EXCEPTION 'Duplicate payers are not allowed'
      USING errcode = '23505';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_payers) x
    WHERE NOT public.is_active_group_member(
      p_group_id,
      (x ->> 'user_id')::uuid
    )
  ) THEN
    RAISE EXCEPTION 'Every payer must be an active group member'
      USING errcode = '23514';
  END IF;

  -- Validate split JSON structure.
  IF p_splits IS NULL OR jsonb_typeof(p_splits) <> 'array' THEN
    RAISE EXCEPTION 'Splits must be a JSON array'
      USING errcode = '22023';
  END IF;

  IF jsonb_array_length(p_splits) NOT BETWEEN 1 AND 20 THEN
    RAISE EXCEPTION 'An expense requires 1-20 participants'
      USING errcode = '22023';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_splits) x
    WHERE coalesce(x ->> 'user_id', '')
        !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       OR coalesce(x ->> 'share_amount_paise', '')
        !~ '^(0|[1-9][0-9]*)$'
  ) THEN
    RAISE EXCEPTION 'Each split requires a valid user ID and non-negative integer share'
      USING errcode = '22023';
  END IF;

  SELECT count(*),
         coalesce(sum((x ->> 'share_amount_paise')::numeric), 0)
  INTO v_split_count, v_split_total
  FROM jsonb_array_elements(p_splits) x;

  IF v_split_total <> p_amount_paise THEN
    RAISE EXCEPTION 'Split shares must equal the expense amount'
      USING errcode = '23514';
  END IF;

  IF (
    SELECT count(DISTINCT (x ->> 'user_id'))
    FROM jsonb_array_elements(p_splits) x
  ) <> v_split_count THEN
    RAISE EXCEPTION 'Duplicate split participants are not allowed'
      USING errcode = '23505';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_splits) x
    WHERE NOT public.is_active_group_member(
      p_group_id,
      (x ->> 'user_id')::uuid
    )
  ) THEN
    RAISE EXCEPTION 'Every split participant must be an active group member'
      USING errcode = '23514';
  END IF;

  -- Legacy paid_by stores the first payer.
  INSERT INTO public.expenses (
    group_id,
    description,
    amount_paise,
    paid_by,
    created_by,
    split_type,
    notes,
    client_request_id,
    client_request_hash
  )
  VALUES (
    p_group_id,
    trim(p_description),
    p_amount_paise,
    (p_payers -> 0 ->> 'user_id')::uuid,
    auth.uid(),
    p_split_type,
    p_notes,
    p_client_request_id,
    v_request_hash
  )
  RETURNING id INTO v_expense_id;

  INSERT INTO public.expense_payers (
    expense_id, user_id, amount_paid_paise
  )
  SELECT
    v_expense_id,
    (x ->> 'user_id')::uuid,
    (x ->> 'amount_paid_paise')::bigint
  FROM jsonb_array_elements(p_payers) x;

  INSERT INTO public.expense_splits (
    expense_id, user_id, share_amount_paise
  )
  SELECT
    v_expense_id,
    (x ->> 'user_id')::uuid,
    (x ->> 'share_amount_paise')::bigint
  FROM jsonb_array_elements(p_splits) x;

  RETURN v_expense_id;
END;
$_$;

ALTER FUNCTION "public"."create_expense_multi"("uuid", "text", bigint, "jsonb", "text", "jsonb", "text", "uuid") OWNER TO "postgres";
REVOKE ALL ON FUNCTION "public"."create_expense_multi"("uuid", "text", bigint, "jsonb", "text", "jsonb", "text", "uuid") FROM PUBLIC, "anon";
GRANT EXECUTE ON FUNCTION "public"."create_expense_multi"("uuid", "text", bigint, "jsonb", "text", "jsonb", "text", "uuid") TO "authenticated";

-- The sender is always the caller. Overpayment is allowed: whether to restrict it is an open
-- product decision, and balances stay correct either way.
CREATE FUNCTION "public"."record_payment"(
  "p_group_id" "uuid",
  "p_to_user_id" "uuid",
  "p_amount_paise" bigint,
  "p_client_request_id" "uuid",
  "p_method" "text" DEFAULT 'other',
  "p_note" "text" DEFAULT NULL
) RETURNS "public"."payments"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_payment public.payments%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING errcode = '28000';
  END IF;

  IF NOT public.is_active_group_member(p_group_id, auth.uid()) THEN
    RAISE EXCEPTION 'You are not an active member of this group' USING errcode = '42501';
  END IF;

  IF p_client_request_id IS NULL THEN
    RAISE EXCEPTION 'A request ID is required' USING errcode = '22023';
  END IF;

  -- Checked before the recipient's membership so a retry still succeeds if they have since left.
  SELECT * INTO v_payment
  FROM public.payments
  WHERE created_by = auth.uid() AND client_request_id = p_client_request_id;

  IF NOT FOUND THEN
    IF p_to_user_id IS NULL OR p_to_user_id = auth.uid()
       OR NOT public.is_active_group_member(p_group_id, p_to_user_id) THEN
      RAISE EXCEPTION 'The recipient must be another active group member' USING errcode = '23514';
    END IF;

    INSERT INTO public.payments (
      group_id, from_user_id, to_user_id, amount_paise, method, note, created_by, client_request_id
    )
    VALUES (
      p_group_id, auth.uid(), p_to_user_id, p_amount_paise, p_method, p_note, auth.uid(), p_client_request_id
    )
    ON CONFLICT (created_by, client_request_id) WHERE client_request_id IS NOT NULL DO NOTHING
    RETURNING * INTO v_payment;

    IF FOUND THEN
      RETURN v_payment;
    END IF;

    -- A concurrent request with the same ID won the race.
    SELECT * INTO STRICT v_payment
    FROM public.payments
    WHERE created_by = auth.uid() AND client_request_id = p_client_request_id;
  END IF;

  IF (v_payment.group_id, v_payment.to_user_id, v_payment.amount_paise, v_payment.method, v_payment.note)
     IS DISTINCT FROM (p_group_id, p_to_user_id, p_amount_paise, p_method, p_note) THEN
    RAISE EXCEPTION 'This request ID was already used for a different payment' USING errcode = '22023';
  END IF;

  RETURN v_payment;
END;
$$;

ALTER FUNCTION "public"."record_payment"("uuid", "uuid", bigint, "uuid", "text", "text") OWNER TO "postgres";
REVOKE ALL ON FUNCTION "public"."record_payment"("uuid", "uuid", bigint, "uuid", "text", "text") FROM PUBLIC, "anon";
GRANT EXECUTE ON FUNCTION "public"."record_payment"("uuid", "uuid", bigint, "uuid", "text", "text") TO "authenticated";

-- ---------------------------------------------------------------------------
-- Former members could still edit and void expenses they created (DB-01)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION "public"."can_manage_expense"("p_expense_id" "uuid", "p_user_id" "uuid" DEFAULT "auth"."uid"()) RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  select exists (
    select 1
    from public.expenses e
    join public.group_members gm
      on gm.group_id = e.group_id
     and gm.user_id = p_user_id
     and gm.status = 'active'
    where e.id = p_expense_id
      and (e.created_by = p_user_id or gm.role = 'admin')
  );
$$;

-- ---------------------------------------------------------------------------
-- Accepting an invite demoted an active admin to member (DB-02)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION "public"."accept_group_invite"("p_token_hash" "text") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  v_invite public.group_invites%rowtype;
  v_active_count integer;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  select * into v_invite
  from public.group_invites
  where token_hash = p_token_hash
  for update;

  if not found
     or v_invite.revoked_at is not null
     or v_invite.expires_at <= now()
     or (v_invite.max_uses is not null and v_invite.uses_count >= v_invite.max_uses) then
    raise exception 'Invitation is invalid, expired, revoked, or fully used'
      using errcode = '22023';
  end if;

  perform 1 from public.groups where id = v_invite.group_id for update;

  -- Already a member: succeed without changing their role or using up the invitation.
  if public.is_active_group_member(v_invite.group_id, auth.uid()) then
    return v_invite.group_id;
  end if;

  select count(*) into v_active_count
  from public.group_members
  where group_id = v_invite.group_id and status = 'active';

  if v_active_count >= 20 then
    raise exception 'This group has reached the maximum of 20 active members'
      using errcode = '23514';
  end if;

  insert into public.group_members (group_id, user_id, role, status)
  values (v_invite.group_id, auth.uid(), 'member', 'active')
  on conflict (group_id, user_id)
  do update set status = 'active', role = 'member', joined_at = now();

  update public.group_invites
  set uses_count = uses_count + 1
  where id = v_invite.id;

  return v_invite.group_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Profile provisioning (DB-06)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION "public"."handle_new_auth_user"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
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

  -- profiles.full_name allows 80 characters; a longer Google name must not block sign-up.
  v_name := trim(left(v_name, 80));

  v_avatar_url := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'avatar_url'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'picture'), '')
  );

  INSERT INTO public.profiles (id, full_name, avatar_url, phone)
  VALUES (new.id, v_name, v_avatar_url, new.phone)
  ON CONFLICT (id) DO NOTHING;

  RETURN new;
END;
$$;

-- ---------------------------------------------------------------------------
-- Least-privilege table access (DB-05)
-- ---------------------------------------------------------------------------
-- Clients never need these, and TRUNCATE is not subject to row level security.
REVOKE TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON ALL TABLES IN SCHEMA "public" FROM "anon", "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public"
  REVOKE TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLES FROM "anon", "authenticated";
REVOKE ALL ON SEQUENCE "public"."activity_events_id_seq" FROM "authenticated";

-- user_id and group_id were writable, so an admin could swap a member for any other user.
REVOKE UPDATE ON TABLE "public"."group_members" FROM "authenticated";
GRANT UPDATE ("status", "role") ON TABLE "public"."group_members" TO "authenticated";

-- Groups are created through create_group; ownership, currency and timestamps are not editable.
REVOKE INSERT, UPDATE ON TABLE "public"."groups" FROM "authenticated";
GRANT UPDATE ("name", "description") ON TABLE "public"."groups" TO "authenticated";
DROP POLICY "groups_insert_creator" ON "public"."groups";

-- A self-asserted phone number could squat on someone else's, because phone is unique.
REVOKE INSERT, UPDATE ON TABLE "public"."profiles" FROM "authenticated";
GRANT INSERT ("id", "full_name", "avatar_url"), UPDATE ("full_name", "avatar_url")
  ON TABLE "public"."profiles" TO "authenticated";

-- uses_count, revoked_at and created_at are server-managed at creation.
REVOKE INSERT ON TABLE "public"."group_invites" FROM "authenticated";
GRANT INSERT ("group_id", "created_by", "token_hash", "expires_at", "max_uses")
  ON TABLE "public"."group_invites" TO "authenticated";

-- Payments are created through record_payment. Recipients keep UPDATE ("status").
REVOKE INSERT ON TABLE "public"."payments" FROM "authenticated";
DROP POLICY "payments_insert_payer" ON "public"."payments";

-- No grant uses these today. They would permit unbalanced expenses if one were ever restored.
DROP POLICY "expenses_insert_member" ON "public"."expenses";
DROP POLICY "expenses_update_creator_admin" ON "public"."expenses";
DROP POLICY "expense_splits_insert_manager" ON "public"."expense_splits";
DROP POLICY "expense_splits_update_manager" ON "public"."expense_splits";
DROP POLICY "expense_splits_delete_manager" ON "public"."expense_splits";

-- Supabase's default privileges can grant EXECUTE to anon separately from PUBLIC.
REVOKE EXECUTE ON FUNCTION
  "public"."accept_group_invite"("text"),
  "public"."can_manage_expense"("uuid", "uuid"),
  "public"."can_view_profile"("uuid"),
  "public"."create_expense"("uuid", "text", bigint, "uuid", "text", "jsonb", "text"),
  "public"."create_group"("text", "text"),
  "public"."is_active_group_member"("uuid", "uuid"),
  "public"."is_group_admin"("uuid", "uuid"),
  "public"."update_expense"("uuid", "text", bigint, "uuid", "text", "jsonb", "text"),
  "public"."update_expense_multi"("uuid", "text", bigint, "jsonb", "text", "jsonb", "text"),
  "public"."void_expense"("uuid")
FROM PUBLIC, "anon";
