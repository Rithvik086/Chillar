-- "I got paid": the person who received money can record it themselves. It is confirmed at once,
-- because the recipient's word is what confirms a payment, and it only lowers what they are owed.
-- Changes no existing data.

CREATE FUNCTION "public"."record_received_payment"(
  "p_group_id" "uuid",
  "p_from_user_id" "uuid",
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
    IF (v_payment.group_id, v_payment.from_user_id, v_payment.to_user_id, v_payment.amount_paise,
        v_payment.method, v_payment.note)
       IS DISTINCT FROM (p_group_id, p_from_user_id, auth.uid(), p_amount_paise, p_method, p_note) THEN
      RAISE EXCEPTION 'This request ID was already used for a different payment'
        USING errcode = '22023', detail = 'request_reused';
    END IF;
    RETURN v_payment;
  END IF;

  IF p_from_user_id IS NULL OR p_from_user_id = auth.uid()
     OR NOT public.is_active_group_member(p_group_id, p_from_user_id) THEN
    RAISE EXCEPTION 'The sender must be another active group member'
      USING errcode = '23514', detail = 'sender_not_member';
  END IF;
  -- payments_set_confirmed_at runs only on updates, so confirmed_at is set here.
  INSERT INTO public.payments (
    group_id, from_user_id, to_user_id, amount_paise, method, note, status, confirmed_at, created_by, client_request_id
  )
  VALUES (
    p_group_id, p_from_user_id, auth.uid(), p_amount_paise, p_method, p_note, 'confirmed', now(), auth.uid(),
    p_client_request_id
  )
  RETURNING * INTO v_payment;
  RETURN v_payment;
END;
$$;

-- A payment that starts out confirmed is reported as confirmed, not as waiting for an answer.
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
    CASE WHEN NEW.status = 'pending' THEN 'payment_recorded' ELSE 'payment_' || NEW.status END,
    NEW.id,
    jsonb_build_object('amount_paise', NEW.amount_paise, 'from_user_id', NEW.from_user_id, 'to_user_id', NEW.to_user_id)
  );
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION
  "public"."record_received_payment"("uuid", "uuid", bigint, "uuid", "text", "text")
FROM PUBLIC, "anon";
GRANT EXECUTE ON FUNCTION
  "public"."record_received_payment"("uuid", "uuid", bigint, "uuid", "text", "text")
TO "authenticated";
