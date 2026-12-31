-- Push notifications about payments and expenses, sent through Expo's push service. pg_net sends a
-- request only after the change is committed, so a push can neither delay nor undo a payment.
-- Nothing is sent until a device registers. Changes no existing data.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_net') THEN
    CREATE EXTENSION IF NOT EXISTS "pg_net" WITH SCHEMA "extensions";
  END IF;
END;
$$;

-- One row per device. A device belongs to whoever signed in on it last.
CREATE TABLE "public"."push_tokens" (
  "token" "text" PRIMARY KEY
    CHECK ("token" ~ '^Expo(nent)?PushToken\[[^][]+\]$' AND char_length("token") <= 200),
  "user_id" "uuid" NOT NULL REFERENCES "public"."profiles"("id") ON DELETE CASCADE,
  "updated_at" timestamp with time zone NOT NULL DEFAULT "now"()
);
CREATE INDEX "push_tokens_user_id_idx" ON "public"."push_tokens" ("user_id");

-- Which devices a request went to, in order, until its answer has been read.
CREATE TABLE "public"."push_requests" (
  "request_id" bigint PRIMARY KEY,
  "tokens" "text"[] NOT NULL,
  "sent_at" timestamp with time zone NOT NULL DEFAULT "now"()
);

ALTER TABLE "public"."push_tokens" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."push_requests" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "public"."push_tokens", "public"."push_requests" FROM PUBLIC, "anon", "authenticated";

CREATE FUNCTION "public"."register_push_token"("p_token" "text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING errcode = '28000';
  END IF;
  INSERT INTO public.push_tokens (token, user_id) VALUES (p_token, auth.uid())
  ON CONFLICT (token) DO UPDATE SET user_id = excluded.user_id, updated_at = clock_timestamp();
  -- Five devices each keeps a push to a full group within Expo's limit of 100 messages a request.
  DELETE FROM public.push_tokens WHERE user_id = auth.uid() AND token NOT IN (
    SELECT token FROM public.push_tokens WHERE user_id = auth.uid()
    ORDER BY (token = p_token) DESC, updated_at DESC, token LIMIT 5
  );
END;
$$;

CREATE FUNCTION "public"."unregister_push_token"("p_token" "text") RETURNS "void"
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  DELETE FROM public.push_tokens WHERE token = p_token AND user_id = auth.uid();
$$;

-- Such as ₹1,20,000 or ₹29.50, the way the app writes it.
CREATE FUNCTION "public"."format_rupees"("p_paise" bigint) RETURNS "text"
    LANGUAGE "sql" IMMUTABLE
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  SELECT '₹' || regexp_replace((p_paise / 100)::text, '(\d)(?=(\d\d)+\d$)', '\1,', 'g')
    || CASE WHEN p_paise % 100 = 0 THEN '' ELSE '.' || lpad((p_paise % 100)::text, 2, '0') END;
$$;

-- Who should hear about an event, and in what words. Nobody hears about what they did themselves,
-- and only current members hear anything.
CREATE FUNCTION "public"."get_push_messages"("p_event" "public"."activity_events")
RETURNS TABLE("user_id" "uuid", "title" "text", "body" "text", "channel" "text")
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  WITH context AS (
    SELECT g.name AS group_name, coalesce(
      (SELECT full_name FROM public.profiles WHERE id = (p_event).actor_id), 'Someone') AS actor
    FROM public.groups g WHERE g.id = (p_event).group_id
  ), message AS (
    SELECT
      CASE WHEN p.from_user_id = (p_event).actor_id THEN p.to_user_id ELSE p.from_user_id END AS user_id,
      CASE (p_event).event_type
        WHEN 'payment_recorded' THEN c.actor || ' says they paid you ' || public.format_rupees(p.amount_paise)
        WHEN 'payment_confirmed' THEN CASE WHEN p.created_by = p.to_user_id
          THEN c.actor || ' recorded ' || public.format_rupees(p.amount_paise) || ' from you'
          ELSE c.actor || ' got your ' || public.format_rupees(p.amount_paise) END
        WHEN 'payment_rejected' THEN c.actor || ' didn''t get your ' || public.format_rupees(p.amount_paise)
        ELSE c.actor || ' cancelled their ' || public.format_rupees(p.amount_paise) || ' payment'
      END AS title,
      CASE (p_event).event_type
        WHEN 'payment_recorded' THEN c.group_name || ': did you get it? Open Chillar to answer.'
        WHEN 'payment_confirmed' THEN c.group_name || ': your balance is up to date.'
        WHEN 'payment_rejected' THEN c.group_name || ': check with them, then record it again if needed.'
        ELSE c.group_name || ': there is nothing left to confirm.'
      END AS body,
      'payments' AS channel
    FROM public.payments p, context c
    WHERE p.id = (p_event).entity_id AND (p_event).event_type LIKE 'payment\_%'
    UNION ALL
    SELECT
      person.user_id,
      c.actor || CASE (p_event).event_type
        WHEN 'expense_created' THEN ' added “' WHEN 'expense_updated' THEN ' changed “' ELSE ' deleted “'
      END || e.description || '”',
      c.group_name || CASE
        WHEN (p_event).event_type = 'expense_voided' THEN ': it no longer counts.'
        WHEN person.impact > 0 THEN ': you lent ' || public.format_rupees(person.impact)
        WHEN person.impact < 0 THEN ': you borrowed ' || public.format_rupees(-person.impact)
        ELSE ': your balance doesn''t change.'
      END,
      'expenses'
    FROM public.expenses e
    CROSS JOIN context c
    CROSS JOIN LATERAL (
      SELECT entry.user_id, sum(entry.amount)::bigint AS impact
      FROM (
        SELECT ep.user_id, ep.amount_paid_paise AS amount FROM public.expense_payers ep WHERE ep.expense_id = e.id
        UNION ALL
        SELECT es.user_id, -es.share_amount_paise FROM public.expense_splits es WHERE es.expense_id = e.id
      ) entry
      GROUP BY entry.user_id
    ) person
    WHERE e.id = (p_event).entity_id
      AND (p_event).event_type IN ('expense_created', 'expense_updated', 'expense_voided')
  )
  SELECT m.user_id, m.title, m.body, m.channel
  FROM message m
  JOIN public.group_members gm
    ON gm.group_id = (p_event).group_id AND gm.user_id = m.user_id AND gm.status = 'active'
  WHERE m.user_id IS DISTINCT FROM (p_event).actor_id;
$$;

-- Expo answers each request with one result per device. Devices where the app is gone are dropped.
CREATE FUNCTION "public"."forget_unreachable_devices"() RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
BEGIN
  WITH answered AS (
    DELETE FROM public.push_requests r USING net._http_response a
    WHERE a.id = r.request_id
    RETURNING r.tokens, r.sent_at, CASE WHEN a.status_code = 200 THEN a.content::jsonb -> 'data' END AS results
  )
  DELETE FROM public.push_tokens t
  USING answered, LATERAL jsonb_array_elements(
    CASE WHEN jsonb_typeof(answered.results) = 'array' THEN answered.results ELSE '[]' END
  ) WITH ORDINALITY result(ticket, position)
  WHERE t.token = answered.tokens[result.position]
    AND result.ticket -> 'details' ->> 'error' = 'DeviceNotRegistered'
    AND t.updated_at <= answered.sent_at; -- Registered again since: it is reachable after all.
  -- pg_net keeps answers for a few hours only.
  DELETE FROM public.push_requests WHERE sent_at < now() - interval '1 day';
END;
$$;

CREATE FUNCTION "public"."send_activity_push"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_tokens text[];
  v_messages jsonb;
  v_request_id bigint;
BEGIN
  -- Whatever goes wrong here must never undo the payment or expense it is about.
  BEGIN
    PERFORM public.forget_unreachable_devices();
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'Could not read push answers: %', SQLERRM;
  END;
  BEGIN
    SELECT array_agg(t.token ORDER BY t.token), jsonb_agg(jsonb_build_object(
      'to', t.token, 'title', m.title, 'body', m.body, 'sound', 'default', 'channelId', m.channel,
      'priority', 'high',
      'data', jsonb_build_object('userId', m.user_id, 'groupId', NEW.group_id, 'expenseId',
        CASE WHEN NEW.event_type LIKE 'expense\_%' THEN NEW.entity_id END)
    ) ORDER BY t.token)
    INTO v_tokens, v_messages
    FROM public.get_push_messages(NEW) m
    JOIN public.push_tokens t ON t.user_id = m.user_id;
    IF v_tokens IS NOT NULL THEN
      v_request_id := net.http_post(
        url := 'https://exp.host/--/api/v2/push/send',
        body := v_messages,
        headers := '{"Content-Type": "application/json", "Accept": "application/json"}'::jsonb,
        timeout_milliseconds := 10000
      );
      INSERT INTO public.push_requests (request_id, tokens) VALUES (v_request_id, v_tokens);
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'Could not send a push: %', SQLERRM;
  END;
  RETURN NULL;
END;
$$;

-- Runs at commit: an expense's activity is recorded before its payers and shares are.
CREATE CONSTRAINT TRIGGER "activity_events_push" AFTER INSERT ON "public"."activity_events"
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW WHEN (NEW.event_type LIKE 'payment\_%' OR NEW.event_type LIKE 'expense\_%')
  EXECUTE FUNCTION "public"."send_activity_push"();

REVOKE ALL ON FUNCTION
  "public"."register_push_token"("text"),
  "public"."unregister_push_token"("text"),
  "public"."format_rupees"(bigint),
  "public"."get_push_messages"("public"."activity_events"),
  "public"."forget_unreachable_devices"(),
  "public"."send_activity_push"()
FROM PUBLIC, "anon", "authenticated";
GRANT EXECUTE ON FUNCTION
  "public"."register_push_token"("text"),
  "public"."unregister_push_token"("text")
TO "authenticated";
