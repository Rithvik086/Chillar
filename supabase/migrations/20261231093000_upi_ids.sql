-- A person's UPI ID, so that others can pay them from the app. It often contains a phone number, so
-- it cannot be read from the table: only people who are in a group together now can ask for it.
-- Changes no existing data.

ALTER TABLE "public"."profiles"
  ADD COLUMN "upi_id" "text",
  ADD CONSTRAINT "profiles_upi_id_check"
    CHECK ("upi_id" ~ '^[a-z0-9][a-z0-9._-]{1,99}@[a-z][a-z0-9]{1,49}$');

-- Null when they have not added one, or when the caller may not see it.
CREATE FUNCTION "public"."get_upi_id"("p_user_id" "uuid") RETURNS "text"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  SELECT p.upi_id FROM public.profiles p
  WHERE p.id = p_user_id AND (p.id = auth.uid() OR EXISTS (
    SELECT 1
    FROM public.group_members mine
    JOIN public.group_members theirs ON theirs.group_id = mine.group_id
    WHERE mine.user_id = auth.uid() AND mine.status = 'active'
      AND theirs.user_id = p_user_id AND theirs.status = 'active'
  ));
$$;

-- The caller's own. Null removes it.
CREATE FUNCTION "public"."set_upi_id"("p_upi_id" "text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING errcode = '28000';
  END IF;
  UPDATE public.profiles SET upi_id = nullif(lower(trim(p_upi_id)), '') WHERE id = auth.uid();
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found' USING errcode = 'P0002';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION "public"."get_upi_id"("uuid"), "public"."set_upi_id"("text") FROM PUBLIC, "anon";
GRANT EXECUTE ON FUNCTION "public"."get_upi_id"("uuid"), "public"."set_upi_id"("text") TO "authenticated";
