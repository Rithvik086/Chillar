import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestDatabase, type TestDatabase } from "./harness";
import { actions, DENIED, payers, splits, type Amounts } from "./helpers";

let db: TestDatabase;
let admin: string;
let member: string;
let other: string;
let outsider: string;
let group: string;

let act: ReturnType<typeof actions>;

const MAX_PAISE = 100_000_000_000;

beforeAll(async () => {
  db = await startTestDatabase();
  act = actions(db);
  [admin, member, other, outsider] = await Promise.all([
    db.createUser(),
    db.createUser(),
    db.createUser(),
    db.createUser(),
  ]);
  group = await db.createGroup(admin, [member, other]);
}, 60_000);

afterAll(async () => {
  await db?.stop();
});

const createExpense = (
  as: string | null,
  amount: number,
  paid: Amounts,
  owed: Amounts,
) =>
  db
    .as(
      as,
      "SELECT public.create_expense_multi($1, 'Dinner', $2, $3::jsonb, 'exact', $4::jsonb) AS id",
      [group, amount, payers(paid), splits(owed)],
    )
    .then(([{ id }]) => id as string);
const recordPayment = (
  as: string | null,
  to: string,
  amount: number,
  requestId?: string,
) => act.pay(as, group, to, amount, requestId);
const count = (from: string, params: unknown[] = []) => act.count(from, params);

describe("group creation", () => {
  it("creates exactly one membership, the creator as an active admin", async () => {
    const id = await db.createGroup(member);
    const { rows } = await db.admin.query(
      "SELECT user_id, role, status FROM public.group_members WHERE group_id = $1",
      [id],
    );
    expect(rows).toEqual([
      { user_id: member, role: "admin", status: "active" },
    ]);
  });

  it("rolls the group back when the membership cannot be created", async () => {
    await db.admin.query(
      "ALTER TABLE public.group_members ADD CONSTRAINT test_block CHECK (role <> 'admin') NOT VALID",
    );
    try {
      const before = await count("public.groups");
      await expect(
        db.as(member, "SELECT public.create_group('Doomed')"),
      ).rejects.toMatchObject({ code: "23514" });
      expect(await count("public.groups")).toBe(before);
    } finally {
      await db.admin.query(
        "ALTER TABLE public.group_members DROP CONSTRAINT test_block",
      );
    }
  });

  it("rejects anonymous callers and invalid names", async () => {
    await expect(
      db.as(null, "SELECT public.create_group('X')"),
    ).rejects.toMatchObject(DENIED);
    await expect(
      db.as(member, "SELECT public.create_group('   ')"),
    ).rejects.toMatchObject({ code: "22023" });
    await expect(
      db.as(member, "SELECT public.create_group(repeat('x', 61))"),
    ).rejects.toMatchObject({ code: "22023" });
  });
});

describe("expense writes", () => {
  it("persists independent payers and participants that both total the amount", async () => {
    const id = await createExpense(
      member,
      1000,
      { [admin]: 300, [member]: 700 },
      { [other]: 1000, [member]: 0 },
    );
    const { rows } = await db.admin.query(
      `SELECT (SELECT sum(amount_paid_paise)::bigint FROM public.expense_payers WHERE expense_id = $1) AS paid,
              (SELECT sum(share_amount_paise)::bigint FROM public.expense_splits WHERE expense_id = $1) AS owed`,
      [id],
    );
    expect(rows[0]).toEqual({ paid: 1000, owed: 1000 });
  });

  it("rejects unbalanced, duplicate, foreign and malformed allocations without leaving rows behind", async () => {
    const before = await count("public.expenses");
    await expect(
      createExpense(member, 1000, { [member]: 999 }, { [other]: 1000 }),
    ).rejects.toMatchObject({ code: "23514" });
    await expect(
      createExpense(member, 1000, { [member]: 1000 }, { [other]: 999 }),
    ).rejects.toMatchObject({ code: "23514" });
    await expect(
      createExpense(member, 1000, { [member]: 1000 }, { [outsider]: 1000 }),
    ).rejects.toMatchObject({ code: "23514" });
    await expect(
      createExpense(member, 1000, { [outsider]: 1000 }, { [member]: 1000 }),
    ).rejects.toMatchObject({ code: "23514" });
    await expect(
      createExpense(
        member,
        1000,
        { [member]: 1000 },
        { [other]: 1500, [member]: -500 },
      ),
    ).rejects.toMatchObject({ code: "22023" });
    const duplicate = JSON.stringify(
      [1, 2].map(() => ({ user_id: member, amount_paid_paise: 500 })),
    );
    await expect(
      db.as(
        member,
        "SELECT public.create_expense_multi($1, 'Dinner', 1000, $2::jsonb, 'exact', $3::jsonb)",
        [group, duplicate, splits({ [other]: 1000 })],
      ),
    ).rejects.toMatchObject({ code: "23505" });
    expect(await count("public.expenses")).toBe(before);
  });

  it("rejects amounts above the ceiling, which clients could not represent safely", async () => {
    const huge = "9007199254740993";
    const one = (key: string, userId: string) =>
      `[{"user_id":"${userId}","${key}":${huge}}]`;
    await expect(
      db.as(
        member,
        "SELECT public.create_expense_multi($1, 'Huge', $2, $3::jsonb, 'exact', $4::jsonb)",
        [
          group,
          huge,
          one("amount_paid_paise", member),
          one("share_amount_paise", other),
        ],
      ),
    ).rejects.toMatchObject({ code: "22023" });
    await expect(
      createExpense(
        member,
        MAX_PAISE + 1,
        { [member]: MAX_PAISE + 1 },
        { [other]: MAX_PAISE + 1 },
      ),
    ).rejects.toMatchObject({ code: "22023" });
    await expect(
      db.admin.query("UPDATE public.expenses SET amount_paise = $1", [
        MAX_PAISE + 1,
      ]),
    ).rejects.toMatchObject({ code: "23514" });
  });

  it("denies outsiders and anonymous callers", async () => {
    await expect(
      createExpense(outsider, 100, { [member]: 100 }, { [other]: 100 }),
    ).rejects.toMatchObject(DENIED);
    await expect(
      createExpense(null, 100, { [member]: 100 }, { [other]: 100 }),
    ).rejects.toMatchObject(DENIED);
  });

  it("allows only the creator or an admin to edit and void, and only until it is voided", async () => {
    const id = await createExpense(
      member,
      500,
      { [member]: 500 },
      { [other]: 500 },
    );
    const edit = (as: string) =>
      act.updateExpense(as, id, { [member]: 600 }, { [other]: 600 });
    await expect(edit(other)).rejects.toMatchObject(DENIED);
    await expect(edit(outsider)).rejects.toMatchObject(DENIED);
    await expect(act.voidExpense(other, id)).rejects.toMatchObject(DENIED);
    await edit(member);
    await act.voidExpense(admin, id);
    await expect(act.voidExpense(member, id)).rejects.toMatchObject({
      code: "P0002",
      detail: "already_voided",
    });
    await expect(edit(member)).rejects.toMatchObject({
      code: "P0002",
      detail: "already_voided",
    });
  });

  it("keeps the original allocations when an edit fails", async () => {
    const id = await createExpense(
      member,
      500,
      { [member]: 500 },
      { [other]: 500 },
    );
    await expect(
      act.updateExpense(member, id, { [member]: 600 }, { [other]: 500 }),
    ).rejects.toMatchObject({ code: "23514" });
    const { rows } = await db.admin.query(
      "SELECT amount_paid_paise FROM public.expense_payers WHERE expense_id = $1",
      [id],
    );
    expect(rows).toEqual([{ amount_paid_paise: 500 }]);
  });

  it("creates one expense for concurrent and repeated requests with the same ID", async () => {
    const requestId = randomUUID();
    const attempt = (amount = 700) =>
      act.createExpense(
        member,
        group,
        { [member]: amount },
        { [other]: amount },
        { requestId },
      );
    const ids = await Promise.all([attempt(), attempt(), attempt(), attempt()]);
    ids.push(await attempt());
    expect(new Set(ids).size).toBe(1);
    expect(
      await count("public.expenses WHERE client_request_id = $1", [requestId]),
    ).toBe(1);
    expect(
      await count("public.activity_events WHERE entity_id = $1", [ids[0]]),
    ).toBe(1);
    await expect(attempt(800)).rejects.toMatchObject({
      code: "22023",
      detail: "request_reused",
    });
  });
});

describe("payments", () => {
  it("records the caller as the sender and creates one payment per request ID", async () => {
    const requestId = randomUUID();
    const results = await Promise.all(
      [1, 2, 3, 4].map(() => recordPayment(member, admin, 250, requestId)),
    );
    const repeated = await recordPayment(member, admin, 250, requestId);
    expect(new Set([...results, repeated].map(({ id }) => id)).size).toBe(1);
    expect(repeated).toMatchObject({
      from_user_id: member,
      created_by: member,
      to_user_id: admin,
      status: "pending",
      confirmed_at: null,
    });
    await expect(
      recordPayment(member, admin, 251, requestId),
    ).rejects.toMatchObject({ code: "22023" });
  });

  it("allows two identical payments when they are separate requests", async () => {
    const [first, second] = [
      await recordPayment(member, admin, 300),
      await recordPayment(member, admin, 300),
    ];
    expect(first.id).not.toBe(second.id);
  });

  it("rejects invalid recipients, amounts and callers", async () => {
    await expect(recordPayment(member, member, 100)).rejects.toMatchObject({
      code: "23514",
    });
    await expect(recordPayment(member, outsider, 100)).rejects.toMatchObject({
      code: "23514",
    });
    await expect(recordPayment(member, admin, 0)).rejects.toMatchObject({
      code: "23514",
    });
    await expect(
      recordPayment(member, admin, MAX_PAISE + 1),
    ).rejects.toMatchObject({ code: "23514" });
    await expect(recordPayment(outsider, admin, 100)).rejects.toMatchObject(
      DENIED,
    );
    await expect(recordPayment(null, admin, 100)).rejects.toMatchObject(DENIED);
  });

  it("cannot be inserted directly, for example with a forged date", async () => {
    await expect(
      db.as(
        member,
        "INSERT INTO public.payments (group_id, from_user_id, to_user_id, amount_paise, created_by, created_at) VALUES ($1, $2, $3, 100, $2, '2001-01-01')",
        [group, member, admin],
      ),
    ).rejects.toMatchObject(DENIED);
  });
});

describe("isolation between groups", () => {
  const tables = [
    "groups",
    "group_members",
    "expenses",
    "expense_payers",
    "expense_splits",
    "payments",
    "activity_events",
    "group_invites",
  ];

  it.each(tables)(
    "hides %s from outsiders and denies anonymous reads",
    async (table) => {
      expect(
        await db.as(
          outsider,
          `SELECT group_id FROM public.${table}`
            .replace("group_id FROM public.groups", "id FROM public.groups")
            .replace(/group_id (FROM public.expense_)/, "expense_id $1"),
        ),
      ).toEqual([]);
      await expect(
        db.as(null, `SELECT 1 FROM public.${table}`),
      ).rejects.toMatchObject(DENIED);
    },
  );

  it("shows profiles only to people who share an active group", async () => {
    expect(await db.as(outsider, "SELECT id FROM public.profiles")).toEqual([
      { id: outsider },
    ]);
    expect(
      await db.as(member, "SELECT id FROM public.profiles WHERE id = $1", [
        admin,
      ]),
    ).toEqual([{ id: admin }]);
  });
});

describe("direct table writes", () => {
  it.each([
    ["expenses", "UPDATE public.expenses SET amount_paise = 1"],
    [
      "expense_payers",
      "UPDATE public.expense_payers SET amount_paid_paise = 1",
    ],
    ["expense_splits", "DELETE FROM public.expense_splits"],
    ["activity_events", "DELETE FROM public.activity_events"],
    ["groups", "DELETE FROM public.groups"],
    ["groups", "UPDATE public.groups SET name = 'Mine'"],
    ["group_members", "DELETE FROM public.group_members"],
    ["group_members", "UPDATE public.group_members SET role = 'admin'"],
    [
      "group_members",
      "INSERT INTO public.group_members (group_id, user_id) SELECT id, created_by FROM public.groups",
    ],
    [
      "group_invites",
      "INSERT INTO public.group_invites (group_id, created_by, token_hash, expires_at) SELECT id, created_by, 'x', now() FROM public.groups",
    ],
    ["group_invites", "UPDATE public.group_invites SET revoked_at = NULL"],
    ["group_invite_uses", "SELECT * FROM public.group_invite_uses"],
    ["group_invite_uses", "DELETE FROM public.group_invite_uses"],
    ["payments", "DELETE FROM public.payments"],
    ["payments", "UPDATE public.payments SET status = 'confirmed'"],
  ])("are denied on %s, even for an admin", async (_table, sql) => {
    await expect(db.as(admin, sql)).rejects.toMatchObject(DENIED);
  });

  it("are limited to a person's own profile", async () => {
    const { rows } = await db.admin.query(
      `SELECT grantee, table_name, column_name, privilege_type FROM information_schema.column_privileges
       WHERE table_schema = 'public' AND grantee IN ('anon', 'authenticated') AND privilege_type <> 'SELECT'
       UNION ALL
       SELECT grantee, table_name, NULL, privilege_type FROM information_schema.table_privileges
       WHERE table_schema = 'public' AND (grantee = 'anon' OR (grantee = 'authenticated' AND privilege_type <> 'SELECT'))`,
    );
    expect(
      new Set(
        rows.map(
          ({ grantee, table_name, column_name, privilege_type }) =>
            `${grantee} ${privilege_type} ${table_name}.${column_name}`,
        ),
      ),
    ).toEqual(
      new Set([
        "authenticated INSERT profiles.id",
        "authenticated INSERT profiles.full_name",
        "authenticated INSERT profiles.avatar_url",
        "authenticated UPDATE profiles.full_name",
        "authenticated UPDATE profiles.avatar_url",
      ]),
    );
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

describe("internal functions", () => {
  it("cannot be called by clients", async () => {
    const { rows } = await db.admin.query(
      `SELECT p.proname FROM pg_proc p
       WHERE p.pronamespace = 'public'::regnamespace AND p.prorettype NOT IN ('trigger'::regtype, 'event_trigger'::regtype)
         AND has_function_privilege('authenticated', p.oid, 'EXECUTE') ORDER BY 1`,
    );
    // A new function has to be added here on purpose.
    expect(rows.map(({ proname }) => proname)).toEqual([
      "accept_group_invite",
      "can_change_bill",
      "can_manage_expense",
      "can_view_bill",
      "can_view_profile",
      "create_expense_multi",
      "create_group",
      "create_group_invite",
      "get_activity",
      "get_group_balances",
      "get_group_overviews",
      "get_invite_preview",
      "get_settled_bills",
      "get_upi_id",
      "is_active_group_member",
      "is_bill_settled",
      "is_group_admin",
      "leave_group",
      "record_payment",
      "record_received_payment",
      "register_push_token",
      "remove_group_member",
      "resolve_payment",
      "revoke_group_invite",
      "set_group_archived",
      "set_group_member_role",
      "set_upi_id",
      "unregister_push_token",
      "update_expense_multi",
      "update_group",
      "void_expense",
    ]);
  });

  it("do not tell outsiders who is in a group", async () => {
    const [row] = await db.as(
      outsider,
      "SELECT public.is_active_group_member($1, $2) AS member, public.is_group_admin($1, $2) AS admin",
      [group, admin],
    );
    expect(row).toEqual({ member: false, admin: false });
    expect(
      await db.as(member, "SELECT public.is_group_admin($1, $2) AS admin", [
        group,
        admin,
      ]),
    ).toEqual([{ admin: true }]);
  });
});

describe("profiles", () => {
  it("lets people edit their name but not claim a phone number or edit others", async () => {
    await db.as(
      member,
      "UPDATE public.profiles SET full_name = 'New Name' WHERE id = $1",
      [member],
    );
    await expect(
      db.as(
        member,
        "UPDATE public.profiles SET phone = '+910000000000' WHERE id = $1",
        [member],
      ),
    ).rejects.toMatchObject(DENIED);
    expect(
      await db.as(
        member,
        "UPDATE public.profiles SET full_name = 'X' WHERE id = $1 RETURNING id",
        [admin],
      ),
    ).toEqual([]);
  });

  it("hides phone numbers, even from people in the same group", async () => {
    await expect(
      db.as(member, "SELECT phone FROM public.profiles"),
    ).rejects.toMatchObject(DENIED);
  });

  it("accepts only https avatar addresses, without blocking sign-up", async () => {
    await expect(
      db.as(
        member,
        "UPDATE public.profiles SET avatar_url = 'http://example.test/a.png' WHERE id = $1",
        [member],
      ),
    ).rejects.toMatchObject({ code: "23514" });
    const id = await db.createUser({
      full_name: "Asha",
      picture: "http://example.test/a.png",
    });
    expect(
      (
        await db.admin.query(
          "SELECT avatar_url FROM public.profiles WHERE id = $1",
          [id],
        )
      ).rows,
    ).toEqual([{ avatar_url: null }]);
  });

  it("provisions a profile when the Google name is longer than the column allows", async () => {
    const id = await db.createUser({
      full_name: "x".repeat(200),
      picture: "https://example.test/a.png",
    });
    const { rows } = await db.admin.query(
      "SELECT char_length(full_name) AS length, avatar_url FROM public.profiles WHERE id = $1",
      [id],
    );
    expect(rows).toEqual([
      { length: 80, avatar_url: "https://example.test/a.png" },
    ]);
  });
});
