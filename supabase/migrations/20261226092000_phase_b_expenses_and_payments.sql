-- Phase B, part 3: expenses and payments.
--
-- Someone who has left was settled when they left, and stays settled: an edit cannot change what a
-- former member paid or owed, and an expense that affects their balance cannot be voided.

-- ---------------------------------------------------------------------------
-- Expenses
-- ---------------------------------------------------------------------------
-- Everything about an expense that can be checked without knowing the group.
CREATE FUNCTION "public"."require_valid_expense"(
  "p_description" "text",
  "p_amount_paise" bigint,
  "p_payers" "jsonb",
  "p_split_type" "text",
  "p_splits" "jsonb",
  "p_notes" "text"
) RETURNS "void"
    LANGUAGE "plpgsql" IMMUTABLE
    SET "search_path" TO 'public', 'pg_temp'
    AS $_$
DECLARE
  c_uuid constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
  v_count integer;
  v_distinct integer;
  v_total numeric;
  v_weight_total numeric;
BEGIN
  IF p_amount_paise IS NULL OR p_amount_paise NOT BETWEEN 1 AND 100000000000 THEN
    RAISE EXCEPTION 'Expense amount must be between 1 and 100000000000 paise' USING errcode = '22023';
  END IF;
  IF p_description IS NULL OR char_length(trim(p_description)) NOT BETWEEN 1 AND 140 THEN
    RAISE EXCEPTION 'Description must contain 1-140 characters' USING errcode = '22023';
  END IF;
  IF char_length(p_notes) > 2000 THEN
    RAISE EXCEPTION 'Notes cannot exceed 2000 characters' USING errcode = '22023';
  END IF;
  IF p_split_type IS NULL OR p_split_type NOT IN ('equal', 'exact', 'percentage', 'shares') THEN
    RAISE EXCEPTION 'Invalid split type' USING errcode = '22023';
  END IF;

  IF p_payers IS NULL OR jsonb_typeof(p_payers) <> 'array' OR jsonb_array_length(p_payers) NOT BETWEEN 1 AND 20 THEN
    RAISE EXCEPTION 'An expense requires 1-20 payers' USING errcode = '22023';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_payers) x
    WHERE coalesce(x ->> 'user_id', '') !~* c_uuid
       OR coalesce(x ->> 'amount_paid_paise', '') !~ '^[1-9][0-9]*$'
  ) THEN
    RAISE EXCEPTION 'Each payer requires a valid user ID and positive integer contribution' USING errcode = '22023';
  END IF;
  SELECT count(*), count(DISTINCT (x ->> 'user_id')::uuid), sum((x ->> 'amount_paid_paise')::numeric)
  INTO v_count, v_distinct, v_total
  FROM jsonb_array_elements(p_payers) x;
  IF v_distinct <> v_count THEN
    RAISE EXCEPTION 'Duplicate payers are not allowed' USING errcode = '23505';
  END IF;
  IF v_total <> p_amount_paise THEN
    RAISE EXCEPTION 'Payer contributions must equal the expense amount' USING errcode = '23514';
  END IF;

  IF p_splits IS NULL OR jsonb_typeof(p_splits) <> 'array' OR jsonb_array_length(p_splits) NOT BETWEEN 1 AND 20 THEN
    RAISE EXCEPTION 'An expense requires 1-20 participants' USING errcode = '22023';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_splits) x
    WHERE coalesce(x ->> 'user_id', '') !~* c_uuid
       OR coalesce(x ->> 'share_amount_paise', '') !~ '^(0|[1-9][0-9]*)$'
  ) THEN
    RAISE EXCEPTION 'Each split requires a valid user ID and non-negative integer share' USING errcode = '22023';
  END IF;
  SELECT count(*), count(DISTINCT (x ->> 'user_id')::uuid), sum((x ->> 'share_amount_paise')::numeric)
  INTO v_count, v_distinct, v_total
  FROM jsonb_array_elements(p_splits) x;
  IF v_distinct <> v_count THEN
    RAISE EXCEPTION 'Duplicate split participants are not allowed' USING errcode = '23505';
  END IF;
  IF v_total <> p_amount_paise THEN
    RAISE EXCEPTION 'Split shares must equal the expense amount' USING errcode = '23514';
  END IF;

  -- The shares must follow from the split type. Rounding may add at most one paisa to a share.
  IF p_split_type IN ('equal', 'exact') THEN
    IF EXISTS (SELECT 1 FROM jsonb_array_elements(p_splits) x WHERE x ->> 'input_value' IS NOT NULL) THEN
      RAISE EXCEPTION 'Only percentage and share splits have an input value' USING errcode = '22023';
    END IF;
    IF p_split_type = 'equal' AND (
      SELECT max((x ->> 'share_amount_paise')::numeric) - min((x ->> 'share_amount_paise')::numeric)
      FROM jsonb_array_elements(p_splits) x
    ) > 1 THEN
      RAISE EXCEPTION 'Shares of an equal split must be equal' USING errcode = '23514';
    END IF;
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_splits) x
    WHERE coalesce(x ->> 'input_value', '') !~ '^(0|[1-9][0-9]{0,6})$'
       OR (p_split_type = 'shares' AND (x ->> 'input_value')::integer NOT BETWEEN 1 AND 1000000)
  ) THEN
    RAISE EXCEPTION 'Each participant requires a valid percentage or number of shares' USING errcode = '22023';
  END IF;
  SELECT sum((x ->> 'input_value')::numeric) INTO v_weight_total FROM jsonb_array_elements(p_splits) x;
  IF p_split_type = 'percentage' AND v_weight_total <> 10000 THEN
    RAISE EXCEPTION 'Percentages must total 100' USING errcode = '23514';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM (
      SELECT (x ->> 'share_amount_paise')::numeric AS share, (x ->> 'input_value')::numeric AS weight
      FROM jsonb_array_elements(p_splits) x
    ) s
    WHERE s.share - div(p_amount_paise * s.weight, v_weight_total) NOT IN (0, 1)
       OR (s.weight = 0 AND s.share <> 0)
  ) THEN
    RAISE EXCEPTION 'Shares do not match the percentages or number of shares' USING errcode = '23514';
  END IF;
END;
$_$;

CREATE FUNCTION "public"."insert_expense_allocations"("p_expense_id" "uuid", "p_payers" "jsonb", "p_splits" "jsonb") RETURNS "void"
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  INSERT INTO public.expense_payers (expense_id, user_id, amount_paid_paise)
  SELECT p_expense_id, (x ->> 'user_id')::uuid, (x ->> 'amount_paid_paise')::bigint
  FROM jsonb_array_elements(p_payers) x;
  INSERT INTO public.expense_splits (expense_id, user_id, share_amount_paise, input_value)
  SELECT p_expense_id, (x ->> 'user_id')::uuid, (x ->> 'share_amount_paise')::bigint, (x ->> 'input_value')::integer
  FROM jsonb_array_elements(p_splits) x;
$$;

-- Unused single-payer wrappers. They could not send a request ID or detect a conflicting edit.
DROP FUNCTION "public"."create_expense"("uuid", "text", bigint, "uuid", "text", "jsonb", "text");
DROP FUNCTION "public"."update_expense"("uuid", "text", bigint, "uuid", "text", "jsonb", "text");

CREATE OR REPLACE FUNCTION "public"."create_expense_multi"("p_group_id" "uuid", "p_description" "text", "p_amount_paise" bigint, "p_payers" "jsonb", "p_split_type" "text", "p_splits" "jsonb", "p_notes" "text" DEFAULT NULL::"text", "p_client_request_id" "uuid" DEFAULT NULL::"uuid") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_expense_id uuid;
  v_request_hash text;
  v_existing public.expenses%ROWTYPE;
BEGIN
  PERFORM public.lock_group(p_group_id);

  -- A retry with the same request ID returns the expense the first attempt created.
  IF p_client_request_id IS NOT NULL THEN
    v_request_hash := md5(jsonb_build_array(
      p_group_id, trim(p_description), p_amount_paise, p_payers, p_split_type, p_splits, p_notes
    )::text);
    PERFORM pg_advisory_xact_lock(hashtextextended(auth.uid()::text || p_client_request_id::text, 0));
    SELECT * INTO v_existing FROM public.expenses
    WHERE created_by = auth.uid() AND client_request_id = p_client_request_id;
    IF FOUND THEN
      IF v_existing.client_request_hash IS DISTINCT FROM v_request_hash THEN
        RAISE EXCEPTION 'This request ID was already used for a different expense'
          USING errcode = '22023', detail = 'request_reused';
      END IF;
      RETURN v_existing.id;
    END IF;
  END IF;

  PERFORM public.require_valid_expense(p_description, p_amount_paise, p_payers, p_split_type, p_splits, p_notes);
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_payers || p_splits) x
    WHERE NOT public.is_active_group_member(p_group_id, (x ->> 'user_id')::uuid)
  ) THEN
    RAISE EXCEPTION 'Every payer and participant must be an active group member'
      USING errcode = '23514', detail = 'participant_not_member';
  END IF;

  INSERT INTO public.expenses (
    group_id, description, amount_paise, paid_by, created_by, split_type, notes, client_request_id, client_request_hash
  )
  VALUES (
    p_group_id, trim(p_description), p_amount_paise,
    (p_payers -> 0 ->> 'user_id')::uuid, -- Legacy column: the first payer. Nothing calculates from it.
    auth.uid(), p_split_type, p_notes, p_client_request_id, v_request_hash
  )
  RETURNING id INTO v_expense_id;
  PERFORM public.insert_expense_allocations(v_expense_id, p_payers, p_splits);
  RETURN v_expense_id;
END;
$$;

DROP FUNCTION "public"."update_expense_multi"("uuid", "text", bigint, "jsonb", "text", "jsonb", "text");
-- p_expected_updated_at is the updated_at the editor started from. The edit is refused if someone
-- else has saved since, instead of silently replacing their version.
CREATE FUNCTION "public"."update_expense_multi"(
  "p_expense_id" "uuid",
  "p_description" "text",
  "p_amount_paise" bigint,
  "p_payers" "jsonb",
  "p_split_type" "text",
  "p_splits" "jsonb",
  "p_expected_updated_at" timestamp with time zone,
  "p_notes" "text" DEFAULT NULL
) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_group_id uuid;
  v_expense public.expenses%ROWTYPE;
  v_outsider boolean;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING errcode = '28000';
  END IF;
  SELECT group_id INTO v_group_id FROM public.expenses WHERE id = p_expense_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Expense not found' USING errcode = 'P0002';
  END IF;
  PERFORM public.lock_group(v_group_id);
  SELECT * INTO v_expense FROM public.expenses WHERE id = p_expense_id FOR UPDATE;
  IF NOT public.can_manage_expense(p_expense_id, auth.uid()) THEN
    RAISE EXCEPTION 'Only the expense creator or a group admin can edit this expense'
      USING errcode = '42501', detail = 'not_expense_manager';
  END IF;
  IF v_expense.voided_at IS NOT NULL THEN
    RAISE EXCEPTION 'This expense has been voided' USING errcode = 'P0002', detail = 'already_voided';
  END IF;
  PERFORM public.require_valid_expense(p_description, p_amount_paise, p_payers, p_split_type, p_splits, p_notes);

  -- Saving what is already saved changes nothing and records nothing. This is also what makes a
  -- retry safe after the response to a successful edit was lost.
  IF (v_expense.description, v_expense.amount_paise, v_expense.split_type, v_expense.notes)
       IS NOT DISTINCT FROM (trim(p_description), p_amount_paise, p_split_type, p_notes)
     AND NOT EXISTS (
       SELECT 1
       FROM (SELECT user_id, amount_paid_paise FROM public.expense_payers WHERE expense_id = p_expense_id) saved
       FULL JOIN (
         SELECT (x ->> 'user_id')::uuid AS user_id, (x ->> 'amount_paid_paise')::bigint AS amount_paid_paise
         FROM jsonb_array_elements(p_payers) x
       ) sent USING (user_id)
       WHERE saved.amount_paid_paise IS DISTINCT FROM sent.amount_paid_paise
     )
     AND NOT EXISTS (
       SELECT 1
       FROM (SELECT user_id, share_amount_paise, input_value FROM public.expense_splits WHERE expense_id = p_expense_id) saved
       FULL JOIN (
         SELECT (x ->> 'user_id')::uuid AS user_id, (x ->> 'share_amount_paise')::bigint AS share_amount_paise,
           (x ->> 'input_value')::integer AS input_value
         FROM jsonb_array_elements(p_splits) x
       ) sent USING (user_id)
       WHERE (saved.share_amount_paise, saved.input_value) IS DISTINCT FROM (sent.share_amount_paise, sent.input_value)
     )
  THEN
    RETURN;
  END IF;

  IF v_expense.updated_at IS DISTINCT FROM p_expected_updated_at THEN
    RAISE EXCEPTION 'This expense was changed by someone else' USING errcode = 'P0001', detail = 'edited_elsewhere';
  END IF;

  -- People who are not active members may stay on the expense, with the same amounts as before.
  SELECT bool_or(NOT was_included) INTO v_outsider
  FROM (
    SELECT user_id, bool_or(saved) AS was_included,
      sum(paid) FILTER (WHERE saved) AS old_paid, sum(paid) FILTER (WHERE NOT saved) AS new_paid,
      sum(owed) FILTER (WHERE saved) AS old_owed, sum(owed) FILTER (WHERE NOT saved) AS new_owed
    FROM (
      SELECT true AS saved, user_id, amount_paid_paise AS paid, 0::bigint AS owed
        FROM public.expense_payers WHERE expense_id = p_expense_id
      UNION ALL
      SELECT true, user_id, 0, share_amount_paise FROM public.expense_splits WHERE expense_id = p_expense_id
      UNION ALL
      SELECT false, (x ->> 'user_id')::uuid, (x ->> 'amount_paid_paise')::bigint, 0 FROM jsonb_array_elements(p_payers) x
      UNION ALL
      SELECT false, (x ->> 'user_id')::uuid, 0, (x ->> 'share_amount_paise')::bigint FROM jsonb_array_elements(p_splits) x
    ) allocation
    GROUP BY user_id
  ) person
  WHERE NOT public.is_active_group_member(v_group_id, user_id)
    AND (NOT was_included
      OR coalesce(old_paid, 0) <> coalesce(new_paid, 0)
      OR coalesce(old_owed, 0) <> coalesce(new_owed, 0));
  IF v_outsider THEN
    RAISE EXCEPTION 'Every payer and participant must be an active group member'
      USING errcode = '23514', detail = 'participant_not_member';
  ELSIF v_outsider IS NOT NULL THEN
    RAISE EXCEPTION 'The amounts of someone who has left the group cannot change'
      USING errcode = 'P0001', detail = 'former_member';
  END IF;

  UPDATE public.expenses
  SET description = trim(p_description),
      amount_paise = p_amount_paise,
      paid_by = (p_payers -> 0 ->> 'user_id')::uuid,
      split_type = p_split_type,
      notes = p_notes
  WHERE id = p_expense_id;
  DELETE FROM public.expense_payers WHERE expense_id = p_expense_id;
  DELETE FROM public.expense_splits WHERE expense_id = p_expense_id;
  PERFORM public.insert_expense_allocations(p_expense_id, p_payers, p_splits);
END;
$$;

CREATE OR REPLACE FUNCTION "public"."void_expense"("p_expense_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_group_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING errcode = '28000';
  END IF;
  SELECT group_id INTO v_group_id FROM public.expenses WHERE id = p_expense_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Expense not found' USING errcode = 'P0002';
  END IF;
  PERFORM public.lock_group(v_group_id);
  PERFORM 1 FROM public.expenses WHERE id = p_expense_id FOR UPDATE;
  IF NOT public.can_manage_expense(p_expense_id, auth.uid()) THEN
    RAISE EXCEPTION 'Only the expense creator or a group admin can void this expense'
      USING errcode = '42501', detail = 'not_expense_manager';
  END IF;
  IF EXISTS (SELECT 1 FROM public.expenses WHERE id = p_expense_id AND voided_at IS NOT NULL) THEN
    RAISE EXCEPTION 'This expense has been voided' USING errcode = 'P0002', detail = 'already_voided';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM (
      SELECT user_id, amount_paid_paise AS amount FROM public.expense_payers WHERE expense_id = p_expense_id
      UNION ALL
      SELECT user_id, -share_amount_paise FROM public.expense_splits WHERE expense_id = p_expense_id
    ) entry
    WHERE NOT public.is_active_group_member(v_group_id, user_id)
    GROUP BY user_id
    HAVING sum(amount) <> 0
  ) THEN
    RAISE EXCEPTION 'The amounts of someone who has left the group cannot change'
      USING errcode = 'P0001', detail = 'former_member';
  END IF;
  UPDATE public.expenses SET voided_at = now(), voided_by = auth.uid() WHERE id = p_expense_id;
END;
$$;

-- ---------------------------------------------------------------------------
-- Payments. Overpaying is allowed: the excess becomes a balance in the other direction.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION "public"."record_payment"(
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
  PERFORM public.lock_group(p_group_id);
  IF p_client_request_id IS NULL THEN
    RAISE EXCEPTION 'A request ID is required' USING errcode = '22023';
  END IF;

  -- Makes a concurrent request with the same ID wait, so it then finds the first one's payment.
  PERFORM pg_advisory_xact_lock(hashtextextended(auth.uid()::text || p_client_request_id::text, 0));
  SELECT * INTO v_payment FROM public.payments
  WHERE created_by = auth.uid() AND client_request_id = p_client_request_id;
  IF FOUND THEN
    IF (v_payment.group_id, v_payment.to_user_id, v_payment.amount_paise, v_payment.method, v_payment.note)
       IS DISTINCT FROM (p_group_id, p_to_user_id, p_amount_paise, p_method, p_note) THEN
      RAISE EXCEPTION 'This request ID was already used for a different payment'
        USING errcode = '22023', detail = 'request_reused';
    END IF;
    RETURN v_payment;
  END IF;

  IF p_to_user_id IS NULL OR p_to_user_id = auth.uid()
     OR NOT public.is_active_group_member(p_group_id, p_to_user_id) THEN
    RAISE EXCEPTION 'The recipient must be another active group member'
      USING errcode = '23514', detail = 'recipient_not_member';
  END IF;
  INSERT INTO public.payments (
    group_id, from_user_id, to_user_id, amount_paise, method, note, created_by, client_request_id
  )
  VALUES (
    p_group_id, auth.uid(), p_to_user_id, p_amount_paise, p_method, p_note, auth.uid(), p_client_request_id
  )
  RETURNING * INTO v_payment;
  RETURN v_payment;
END;
$$;

-- The recipient confirms or rejects a pending payment; the sender may cancel it until then.
-- Repeating a request that already succeeded returns the payment again.
CREATE FUNCTION "public"."resolve_payment"("p_payment_id" "uuid", "p_status" "text") RETURNS "public"."payments"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_payment public.payments%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING errcode = '28000';
  END IF;
  IF p_status IS NULL OR p_status NOT IN ('confirmed', 'rejected', 'cancelled') THEN
    RAISE EXCEPTION 'Invalid payment status' USING errcode = '22023';
  END IF;
  SELECT * INTO v_payment FROM public.payments WHERE id = p_payment_id;
  IF NOT FOUND OR NOT public.is_active_group_member(v_payment.group_id, auth.uid()) THEN
    RAISE EXCEPTION 'Payment not found' USING errcode = 'P0002';
  END IF;
  PERFORM public.lock_group(v_payment.group_id);
  SELECT * INTO v_payment FROM public.payments WHERE id = p_payment_id FOR UPDATE;

  IF auth.uid() <> (CASE WHEN p_status = 'cancelled' THEN v_payment.from_user_id ELSE v_payment.to_user_id END) THEN
    RAISE EXCEPTION 'Only the recipient can confirm or reject a payment, and only the sender can cancel it'
      USING errcode = '42501', detail = 'not_payment_party';
  END IF;
  IF v_payment.status = p_status THEN
    RETURN v_payment;
  END IF;
  IF v_payment.status <> 'pending' THEN
    RAISE EXCEPTION 'This payment has already been answered or cancelled'
      USING errcode = 'P0001', detail = 'payment_resolved';
  END IF;
  UPDATE public.payments SET status = p_status WHERE id = p_payment_id RETURNING * INTO v_payment;
  RETURN v_payment;
END;
$$;

CREATE OR REPLACE FUNCTION "public"."log_payment_activity"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.status = OLD.status THEN
    RETURN NEW;
  END IF;
  INSERT INTO public.activity_events (group_id, actor_id, event_type, entity_id, metadata)
  VALUES (
    NEW.group_id,
    CASE WHEN TG_OP = 'INSERT' THEN NEW.created_by ELSE auth.uid() END,
    CASE WHEN TG_OP = 'INSERT' THEN 'payment_recorded' ELSE 'payment_' || NEW.status END,
    NEW.id,
    jsonb_build_object('amount_paise', NEW.amount_paise, 'from_user_id', NEW.from_user_id, 'to_user_id', NEW.to_user_id)
  );
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------
REVOKE UPDATE ON TABLE "public"."payments" FROM "authenticated";
DROP POLICY "payments_update_recipient" ON "public"."payments";

REVOKE ALL ON FUNCTION
  "public"."require_valid_expense"("text", bigint, "jsonb", "text", "jsonb", "text"),
  "public"."insert_expense_allocations"("uuid", "jsonb", "jsonb")
FROM PUBLIC, "anon", "authenticated";

REVOKE ALL ON FUNCTION
  "public"."update_expense_multi"("uuid", "text", bigint, "jsonb", "text", "jsonb", timestamp with time zone, "text"),
  "public"."resolve_payment"("uuid", "text")
FROM PUBLIC, "anon";
GRANT EXECUTE ON FUNCTION
  "public"."update_expense_multi"("uuid", "text", bigint, "jsonb", "text", "jsonb", timestamp with time zone, "text"),
  "public"."resolve_payment"("uuid", "text")
TO "authenticated";
