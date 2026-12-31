-- Up to three photos of the bill per expense, in a private storage bucket. They are temporary: once
-- the group is settled, the app deletes them. Deletes no data itself.
--
-- A photo's path is <group>/<expense>/<1, 2 or 3>.jpg. The numbered names are what limits an expense
-- to three, also when several uploads run at once. There is no table: storage.objects is the record.
--
-- Files must be deleted through the Storage API, because deleting rows of storage.objects leaves the
-- files behind. So the database decides which photos may go, and the app of any member removes them.

INSERT INTO "storage"."buckets" ("id", "name", "public", "file_size_limit", "allowed_mime_types")
VALUES ('bills', 'bills', false, 5242880, ARRAY['image/jpeg'])
ON CONFLICT ("id") DO UPDATE SET
  "public" = excluded."public",
  "file_size_limit" = excluded."file_size_limit",
  "allowed_mime_types" = excluded."allowed_mime_types";

CREATE FUNCTION "public"."is_bill_path"("p_path" "text") RETURNS boolean
    LANGUAGE "sql" IMMUTABLE
    SET "search_path" TO 'public', 'pg_temp'
    AS $_$
  SELECT coalesce(p_path ~ '^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/){2}[1-3]\.jpg$', false);
$_$;

CREATE FUNCTION "public"."can_view_bill"("p_path" "text") RETURNS boolean
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
BEGIN
  RETURN public.is_bill_path(p_path) AND public.is_active_group_member(split_part(p_path, '/', 1)::uuid);
END;
$$;

-- The same people who can edit the expense.
CREATE FUNCTION "public"."can_change_bill"("p_path" "text") RETURNS boolean
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
BEGIN
  IF NOT public.is_bill_path(p_path) THEN
    RETURN false;
  END IF;
  RETURN EXISTS (
    SELECT 1 FROM public.expenses e JOIN public.groups g ON g.id = e.group_id
    WHERE e.id = split_part(p_path, '/', 2)::uuid AND e.group_id = split_part(p_path, '/', 1)::uuid
      AND e.voided_at IS NULL AND g.archived_at IS NULL
      AND public.can_manage_expense(e.id)
  );
END;
$$;

-- Whether the group has settled up since a photo was added: every balance is zero, no payment waits
-- for an answer, and since the photo a payment was confirmed, an expense was voided or another one
-- was added. Without that last condition, a photo would vanish at once when its own expense is what brings the balances to zero, for example
-- when it uses up an advance payment.
CREATE FUNCTION "public"."is_bill_settled"("p_path" "text", "p_added_at" timestamp with time zone) RETURNS boolean
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_group_id uuid;
BEGIN
  IF NOT public.can_view_bill(p_path) THEN
    RETURN false;
  END IF;
  v_group_id := split_part(p_path, '/', 1)::uuid;
  RETURN (
      EXISTS (SELECT 1 FROM public.payments
        WHERE group_id = v_group_id AND confirmed_at > p_added_at)
      OR EXISTS (SELECT 1 FROM public.expenses
        WHERE group_id = v_group_id AND (voided_at > p_added_at
          OR (created_at > p_added_at AND id <> split_part(p_path, '/', 2)::uuid)))
    )
    AND NOT EXISTS (SELECT 1 FROM public.payments WHERE group_id = v_group_id AND status = 'pending')
    AND NOT EXISTS (SELECT 1 FROM public.derive_group_balances(v_group_id) WHERE balance_paise <> 0);
END;
$$;

-- Photos the app should delete now. Runs with the caller's rights, so the policies below apply.
CREATE FUNCTION "public"."get_settled_bills"("p_group_id" "uuid") RETURNS SETOF "text"
    LANGUAGE "sql" STABLE
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  SELECT o.name FROM storage.objects o
  WHERE o.bucket_id = 'bills' AND o.name LIKE p_group_id::text || '/%'
    AND public.is_bill_settled(o.name, o.created_at)
  ORDER BY o.name
  LIMIT 100;
$$;

CREATE POLICY "bills_select_member" ON "storage"."objects" FOR SELECT TO "authenticated"
  USING ("bucket_id" = 'bills' AND "public"."can_view_bill"("name"));
CREATE POLICY "bills_insert_expense_manager" ON "storage"."objects" FOR INSERT TO "authenticated"
  WITH CHECK ("bucket_id" = 'bills' AND "public"."can_change_bill"("name"));
CREATE POLICY "bills_delete_manager_or_settled" ON "storage"."objects" FOR DELETE TO "authenticated"
  USING ("bucket_id" = 'bills' AND ("public"."can_change_bill"("name") OR "public"."is_bill_settled"("name", "created_at")));

REVOKE ALL ON FUNCTION "public"."is_bill_path"("text") FROM PUBLIC, "anon", "authenticated";
REVOKE ALL ON FUNCTION
  "public"."can_view_bill"("text"),
  "public"."can_change_bill"("text"),
  "public"."is_bill_settled"("text", timestamp with time zone),
  "public"."get_settled_bills"("uuid")
FROM PUBLIC, "anon";
GRANT EXECUTE ON FUNCTION
  "public"."can_view_bill"("text"),
  "public"."can_change_bill"("text"),
  "public"."is_bill_settled"("text", timestamp with time zone),
  "public"."get_settled_bills"("uuid")
TO "authenticated";
