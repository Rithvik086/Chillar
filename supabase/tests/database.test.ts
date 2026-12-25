import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestDatabase, type TestDatabase } from "./harness";

let db: TestDatabase;
let admin: string;
let member: string;
let other: string;
let outsider: string;
let group: string;

const MAX_PAISE = 100_000_000_000;
const DENIED = { code: "42501" };
const OUTSIDE_ROW = { code: "42501" };

beforeAll(async () => {
  db = await startTestDatabase();
  [admin, member, other, outsider] = await Promise.all([db.createUser(), db.createUser(), db.createUser(), db.createUser()]);
  group = await db.createGroup(admin, [member, other]);
}, 60_000);

afterAll(async () => {
  await db?.stop();
});

const payers = (entries: Record<string, number>) =>
  JSON.stringify(Object.entries(entries).map(([user_id, amount_paid_paise]) => ({ user_id, amount_paid_paise })));
const splits = (entries: Record<string, number>) =>
  JSON.stringify(Object.entries(entries).map(([user_id, share_amount_paise]) => ({ user_id, share_amount_paise })));

async function createExpense(
  as: string | null,
  amount: number,
  paid: Record<string, number>,
  owed: Record<string, number>,
  options: { requestId?: string; groupId?: string } = {},
): Promise<string> {
  const args: unknown[] = [options.groupId ?? group, amount, payers(paid), splits(owed)];
  let sql = "SELECT public.create_expense_multi($1, 'Dinner', $2, $3::jsonb, 'exact', $4::jsonb, NULL";
  if (options.requestId) {
    args.push(options.requestId);
    sql += ", $5";
  }
  const [{ id }] = await db.as(as, `${sql}) AS id`, args);
  return id;
}

const recordPayment = (as: string | null, to: string, amount: number, requestId: string = randomUUID(), groupId = group) =>
  db.as(as, "SELECT * FROM public.record_payment($1, $2, $3, $4)", [groupId, to, amount, requestId]);

async function count(sql: string, params: unknown[] = []): Promise<number> {
  return (await db.admin.query(`SELECT count(*) AS n FROM ${sql}`, params)).rows[0].n;
}

describe("group creation", () => {
  it("creates exactly one membership, the creator as an active admin", async () => {
    const id = await db.createGroup(member);
    const { rows } = await db.admin.query("SELECT user_id, role, status FROM public.group_members WHERE group_id = $1", [id]);
    expect(rows).toEqual([{ user_id: member, role: "admin", status: "active" }]);
  });

  it("rolls the group back when the membership cannot be created", async () => {
    await db.admin.query("ALTER TABLE public.group_members ADD CONSTRAINT test_block CHECK (role <> 'admin') NOT VALID");
    try {
      const before = await count("public.groups");
      await expect(db.as(member, "SELECT public.create_group('Doomed')")).rejects.toMatchObject({ code: "23514" });
      expect(await count("public.groups")).toBe(before);
    } finally {
      await db.admin.query("ALTER TABLE public.group_members DROP CONSTRAINT test_block");
    }
  });

  it("rejects anonymous callers and invalid names", async () => {
    await expect(db.as(null, "SELECT public.create_group('X')")).rejects.toMatchObject(DENIED);
    await expect(db.as(member, "SELECT public.create_group('   ')")).rejects.toMatchObject({ code: "22023" });
    await expect(db.as(member, "SELECT public.create_group(repeat('x', 61))")).rejects.toMatchObject({ code: "22023" });
  });
});

describe("expense writes", () => {
  it("persists independent payers and participants that both total the amount", async () => {
    const id = await createExpense(member, 1000, { [admin]: 300, [member]: 700 }, { [other]: 1000, [member]: 0 });
    const { rows } = await db.admin.query(
      `SELECT (SELECT sum(amount_paid_paise)::bigint FROM public.expense_payers WHERE expense_id = $1) AS paid,
              (SELECT sum(share_amount_paise)::bigint FROM public.expense_splits WHERE expense_id = $1) AS owed`,
      [id],
    );
    expect(rows[0]).toEqual({ paid: 1000, owed: 1000 });
  });

  it("rejects unbalanced, duplicate, foreign and malformed allocations without leaving rows behind", async () => {
    const before = await count("public.expenses");
    await expect(createExpense(member, 1000, { [member]: 999 }, { [other]: 1000 })).rejects.toMatchObject({ code: "23514" });
    await expect(createExpense(member, 1000, { [member]: 1000 }, { [other]: 999 })).rejects.toMatchObject({ code: "23514" });
    await expect(createExpense(member, 1000, { [member]: 1000 }, { [outsider]: 1000 })).rejects.toMatchObject({ code: "23514" });
    await expect(createExpense(member, 1000, { [outsider]: 1000 }, { [member]: 1000 })).rejects.toMatchObject({ code: "23514" });
    await expect(createExpense(member, 1000, { [member]: 1000 }, { [other]: 1500, [member]: -500 })).rejects.toMatchObject({ code: "22023" });
    const duplicate = JSON.stringify([1, 2].map(() => ({ user_id: member, amount_paid_paise: 500 })));
    await expect(
      db.as(member, "SELECT public.create_expense_multi($1, 'Dinner', 1000, $2::jsonb, 'exact', $3::jsonb)", [group, duplicate, splits({ [other]: 1000 })]),
    ).rejects.toMatchObject({ code: "23505" });
    expect(await count("public.expenses")).toBe(before);
  });

  it("rejects amounts above the ceiling, which clients could not represent safely", async () => {
    const huge = "9007199254740993";
    const one = (key: string, userId: string) => `[{"user_id":"${userId}","${key}":${huge}}]`;
    await expect(
      db.as(member, "SELECT public.create_expense_multi($1, 'Huge', $2, $3::jsonb, 'exact', $4::jsonb)", [
        group, huge, one("amount_paid_paise", member), one("share_amount_paise", other),
      ]),
    ).rejects.toMatchObject({ code: "23514" });
    await expect(createExpense(member, MAX_PAISE + 1, { [member]: MAX_PAISE + 1 }, { [other]: MAX_PAISE + 1 })).rejects.toMatchObject({ code: "23514" });
  });

  it("denies outsiders and anonymous callers", async () => {
    await expect(createExpense(outsider, 100, { [member]: 100 }, { [other]: 100 })).rejects.toMatchObject(DENIED);
    await expect(createExpense(null, 100, { [member]: 100 }, { [other]: 100 })).rejects.toMatchObject(DENIED);
  });

  it("allows only the creator or an admin to edit and void, and only once", async () => {
    const id = await createExpense(member, 500, { [member]: 500 }, { [other]: 500 });
    const update = "SELECT public.update_expense_multi($1, 'Edited', 600, $2::jsonb, 'exact', $3::jsonb)";
    const args = [id, payers({ [member]: 600 }), splits({ [other]: 600 })];
    await expect(db.as(other, update, args)).rejects.toMatchObject(DENIED);
    await expect(db.as(outsider, update, args)).rejects.toMatchObject(DENIED);
    await expect(db.as(other, "SELECT public.void_expense($1)", [id])).rejects.toMatchObject(DENIED);
    await db.as(member, update, args);
    await db.as(admin, "SELECT public.void_expense($1)", [id]);
    await expect(db.as(member, "SELECT public.void_expense($1)", [id])).rejects.toMatchObject({ code: "P0002" });
    await expect(db.as(member, update, args)).rejects.toMatchObject({ code: "P0002" });
  });

  it("keeps the original allocations when an edit fails", async () => {
    const id = await createExpense(member, 500, { [member]: 500 }, { [other]: 500 });
    await expect(
      db.as(member, "SELECT public.update_expense_multi($1, 'Bad', 600, $2::jsonb, 'exact', $3::jsonb)", [
        id, payers({ [member]: 600 }), splits({ [other]: 500 }),
      ]),
    ).rejects.toMatchObject({ code: "23514" });
    const { rows } = await db.admin.query("SELECT amount_paid_paise FROM public.expense_payers WHERE expense_id = $1", [id]);
    expect(rows).toEqual([{ amount_paid_paise: 500 }]);
  });

  it("stops a former member from changing expenses they created", async () => {
    const leaver = await db.createUser();
    const groupId = await db.createGroup(admin, [leaver, member]);
    const id = await createExpense(leaver, 500, { [leaver]: 500 }, { [member]: 500 }, { groupId });
    await db.as(leaver, "UPDATE public.group_members SET status = 'left' WHERE group_id = $1 AND user_id = $2", [groupId, leaver]);
    await expect(db.as(leaver, "SELECT public.void_expense($1)", [id])).rejects.toMatchObject(DENIED);
    expect(await count("public.expenses WHERE id = $1 AND voided_at IS NULL", [id])).toBe(1);
  });

  it("creates one expense for concurrent and repeated requests with the same ID", async () => {
    const requestId = randomUUID();
    const attempt = () => createExpense(member, 700, { [member]: 700 }, { [other]: 700 }, { requestId });
    const ids = await Promise.all([attempt(), attempt(), attempt(), attempt()]);
    ids.push(await attempt());
    expect(new Set(ids).size).toBe(1);
    expect(await count("public.expenses WHERE client_request_id = $1", [requestId])).toBe(1);
    expect(await count("public.activity_events WHERE entity_id = $1", [ids[0]])).toBe(1);
    await expect(createExpense(member, 800, { [member]: 800 }, { [other]: 800 }, { requestId })).rejects.toMatchObject({ code: "22023" });
  });
});

describe("payments", () => {
  it("records the caller as the sender and creates one payment per request ID", async () => {
    const requestId = randomUUID();
    const results = await Promise.all([1, 2, 3, 4].map(() => recordPayment(member, admin, 250, requestId)));
    const repeated = await recordPayment(member, admin, 250, requestId);
    expect(new Set([...results.flat(), ...repeated].map(({ id }) => id)).size).toBe(1);
    expect(repeated[0]).toMatchObject({ from_user_id: member, created_by: member, to_user_id: admin, status: "pending", confirmed_at: null });
    await expect(recordPayment(member, admin, 251, requestId)).rejects.toMatchObject({ code: "22023" });
  });

  it("allows two identical payments when they are separate requests", async () => {
    const [[first], [second]] = [await recordPayment(member, admin, 300), await recordPayment(member, admin, 300)];
    expect(first.id).not.toBe(second.id);
  });

  it("rejects invalid recipients, amounts and callers", async () => {
    await expect(recordPayment(member, member, 100)).rejects.toMatchObject({ code: "23514" });
    await expect(recordPayment(member, outsider, 100)).rejects.toMatchObject({ code: "23514" });
    await expect(recordPayment(member, admin, 0)).rejects.toMatchObject({ code: "23514" });
    await expect(recordPayment(member, admin, MAX_PAISE + 1)).rejects.toMatchObject({ code: "23514" });
    await expect(recordPayment(outsider, admin, 100)).rejects.toMatchObject(DENIED);
    await expect(recordPayment(null, admin, 100)).rejects.toMatchObject(DENIED);
  });

  it("cannot be inserted directly, for example with a forged date", async () => {
    await expect(
      db.as(member, "INSERT INTO public.payments (group_id, from_user_id, to_user_id, amount_paise, created_by, created_at) VALUES ($1, $2, $3, 100, $2, '2001-01-01')", [group, member, admin]),
    ).rejects.toMatchObject(DENIED);
  });

  it("lets only the recipient confirm, once, and only by changing the status", async () => {
    const [{ id }] = await recordPayment(member, admin, 400);
    const confirm = "UPDATE public.payments SET status = 'confirmed' WHERE id = $1 RETURNING status, confirmed_at";
    expect(await db.as(member, confirm, [id])).toEqual([]);
    expect(await db.as(other, confirm, [id])).toEqual([]);
    expect(await db.as(outsider, confirm, [id])).toEqual([]);
    await expect(db.as(null, confirm, [id])).rejects.toMatchObject(DENIED);
    await expect(db.as(admin, "UPDATE public.payments SET amount_paise = 1 WHERE id = $1", [id])).rejects.toMatchObject(DENIED);
    await expect(db.as(admin, "UPDATE public.payments SET status = 'cancelled' WHERE id = $1", [id])).rejects.toMatchObject(OUTSIDE_ROW);
    const [confirmed] = await db.as(admin, confirm, [id]);
    expect(confirmed.status).toBe("confirmed");
    expect(confirmed.confirmed_at).not.toBeNull();
    expect(await db.as(admin, "UPDATE public.payments SET status = 'rejected' WHERE id = $1 RETURNING id", [id])).toEqual([]);
  });
});

describe("isolation between groups", () => {
  const tables = ["groups", "group_members", "expenses", "expense_payers", "expense_splits", "payments", "activity_events", "group_invites"];

  it.each(tables)("hides %s from outsiders and denies anonymous reads", async (table) => {
    expect(await db.as(outsider, `SELECT * FROM public.${table}`)).toEqual([]);
    await expect(db.as(null, `SELECT * FROM public.${table}`)).rejects.toMatchObject(DENIED);
  });

  it("shows profiles only to people who share an active group", async () => {
    expect(await db.as(outsider, "SELECT id FROM public.profiles")).toEqual([{ id: outsider }]);
    expect(await db.as(member, "SELECT id FROM public.profiles WHERE id = $1", [admin])).toEqual([{ id: admin }]);
  });
});

describe("direct table writes", () => {
  it.each([
    ["expenses", "UPDATE public.expenses SET amount_paise = 1"],
    ["expense_payers", "UPDATE public.expense_payers SET amount_paid_paise = 1"],
    ["expense_splits", "DELETE FROM public.expense_splits"],
    ["activity_events", "DELETE FROM public.activity_events"],
    ["groups", "DELETE FROM public.groups"],
    ["group_members", "DELETE FROM public.group_members"],
    ["payments", "DELETE FROM public.payments"],
  ])("are denied on %s, even for an admin", async (_table, sql) => {
    await expect(db.as(admin, sql)).rejects.toMatchObject(DENIED);
  });

  it("gives client roles no TRUNCATE, TRIGGER, REFERENCES or MAINTAIN privilege", async () => {
    const { rows } = await db.admin.query(
      `SELECT r.role, c.relname, p.privilege
       FROM pg_class c
       CROSS JOIN (VALUES ('anon'), ('authenticated')) r(role)
       CROSS JOIN (VALUES ('TRUNCATE'), ('TRIGGER'), ('REFERENCES'), ('MAINTAIN')) p(privilege)
       WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'
         AND has_table_privilege(r.role, c.oid, p.privilege)`,
    );
    expect(rows).toEqual([]);
  });

  it("does not let anon execute any public function that is not a trigger", async () => {
    const { rows } = await db.admin.query(
      `SELECT p.proname FROM pg_proc p
       WHERE p.pronamespace = 'public'::regnamespace
         AND p.prorettype NOT IN ('trigger'::regtype, 'event_trigger'::regtype)
         AND has_function_privilege('anon', p.oid, 'EXECUTE')`,
    );
    expect(rows).toEqual([]);
  });

  it("pins the search path of every SECURITY DEFINER function", async () => {
    const { rows } = await db.admin.query(
      `SELECT proname FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND prosecdef
         AND NOT EXISTS (SELECT 1 FROM unnest(proconfig) c WHERE c LIKE 'search_path=%')`,
    );
    expect(rows).toEqual([]);
  });
});

describe("membership and group administration", () => {
  it("stops an admin from replacing a member with someone else", async () => {
    await expect(
      db.as(admin, "UPDATE public.group_members SET user_id = $1 WHERE group_id = $2 AND user_id = $3", [outsider, group, other]),
    ).rejects.toMatchObject(DENIED);
  });

  it("does not let an ordinary member promote themselves or remove others", async () => {
    await expect(
      db.as(member, "UPDATE public.group_members SET role = 'admin' WHERE group_id = $1 AND user_id = $2", [group, member]),
    ).rejects.toMatchObject(OUTSIDE_ROW);
    expect(
      await db.as(member, "UPDATE public.group_members SET status = 'removed' WHERE group_id = $1 AND user_id = $2 RETURNING id", [group, other]),
    ).toEqual([]);
  });

  it("lets an admin rename the group but not change its owner; members can do neither", async () => {
    await db.as(admin, "UPDATE public.groups SET name = 'Renamed' WHERE id = $1", [group]);
    await expect(db.as(admin, "UPDATE public.groups SET created_by = $1 WHERE id = $2", [member, group])).rejects.toMatchObject(DENIED);
    expect(await db.as(member, "UPDATE public.groups SET name = 'Mine' WHERE id = $1 RETURNING id", [group])).toEqual([]);
  });

  it("lets people edit their name but not claim a phone number or edit others", async () => {
    await db.as(member, "UPDATE public.profiles SET full_name = 'New Name' WHERE id = $1", [member]);
    await expect(db.as(member, "UPDATE public.profiles SET phone = '+910000000000' WHERE id = $1", [member])).rejects.toMatchObject(DENIED);
    expect(await db.as(member, "UPDATE public.profiles SET full_name = 'X' WHERE id = $1 RETURNING id", [admin])).toEqual([]);
  });

  it("provisions a profile when the Google name is longer than the column allows", async () => {
    const id = await db.createUser({ full_name: "x".repeat(200), picture: "https://example.test/a.png" });
    const { rows } = await db.admin.query("SELECT char_length(full_name) AS length, avatar_url FROM public.profiles WHERE id = $1", [id]);
    expect(rows).toEqual([{ length: 80, avatar_url: "https://example.test/a.png" }]);
  });
});

describe("invitations", () => {
  const invite = async (groupId: string, options = "now() + interval '1 day', NULL"): Promise<string> => {
    const token = randomUUID();
    await db.as(admin, `INSERT INTO public.group_invites (group_id, created_by, token_hash, expires_at, max_uses) VALUES ($1, $2, $3, ${options})`, [groupId, admin, token]);
    return token;
  };
  const accept = (as: string | null, token: string) => db.as(as, "SELECT public.accept_group_invite($1) AS id", [token]);

  it("adds a new member and counts the use", async () => {
    const groupId = await db.createGroup(admin);
    const token = await invite(groupId);
    expect(await accept(member, token)).toEqual([{ id: groupId }]);
    expect(await count("public.group_invites WHERE token_hash = $1 AND uses_count = 1", [token])).toBe(1);
  });

  it("does not demote an admin or use up the invitation when a member opens it", async () => {
    const groupId = await db.createGroup(admin);
    const token = await invite(groupId);
    await accept(admin, token);
    expect(await count("public.group_members WHERE group_id = $1 AND user_id = $2 AND role = 'admin'", [groupId, admin])).toBe(1);
    expect(await count("public.group_invites WHERE token_hash = $1 AND uses_count = 0", [token])).toBe(1);
  });

  it("rejects expired, used-up, revoked and unknown invitations, and anonymous callers", async () => {
    const groupId = await db.createGroup(admin);
    const expired = await invite(groupId, "now() - interval '1 second', NULL");
    await expect(accept(member, expired)).rejects.toMatchObject({ code: "22023" });
    const single = await invite(groupId, "now() + interval '1 day', 1");
    await accept(member, single);
    await expect(accept(other, single)).rejects.toMatchObject({ code: "22023" });
    const revoked = await invite(groupId);
    await db.as(admin, "UPDATE public.group_invites SET revoked_at = now() WHERE token_hash = $1", [revoked]);
    await expect(accept(other, revoked)).rejects.toMatchObject({ code: "22023" });
    await expect(accept(other, "unknown")).rejects.toMatchObject({ code: "22023" });
    await expect(accept(null, revoked)).rejects.toMatchObject(DENIED);
  });

  it("can be created only by an admin, with a server-managed use count", async () => {
    const sql = "INSERT INTO public.group_invites (group_id, created_by, token_hash, expires_at) VALUES ($1, $2, $3, now() + interval '1 day')";
    await expect(db.as(member, sql, [group, member, randomUUID()])).rejects.toMatchObject(OUTSIDE_ROW);
    await expect(
      db.as(admin, "INSERT INTO public.group_invites (group_id, created_by, token_hash, expires_at, uses_count) VALUES ($1, $2, $3, now(), 5)", [group, admin, randomUUID()]),
    ).rejects.toMatchObject(DENIED);
  });

  it("never exceeds 20 active members when people join at the same time", async () => {
    const fillers = await Promise.all(Array.from({ length: 18 }, () => db.createUser()));
    const groupId = await db.createGroup(admin, fillers);
    const token = await invite(groupId);
    const joiners = await Promise.all(Array.from({ length: 5 }, () => db.createUser()));
    const outcomes = await Promise.allSettled(joiners.map((id) => accept(id, token)));
    expect(outcomes.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
    expect(await count("public.group_members WHERE group_id = $1 AND status = 'active'", [groupId])).toBe(20);
  });
});
