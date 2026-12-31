import { randomUUID } from "node:crypto";
import {
  applyConfirmedSettlements,
  calculateBalances,
  splitByPercentage,
  splitByShares,
  splitEqually,
  type Expense,
  type ProposedSettlement,
} from "@chillar/core";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { startTestDatabase, type TestDatabase } from "./harness";
import { actions, DENIED, refused, type Amounts } from "./helpers";

let db: TestDatabase;
let act: ReturnType<typeof actions>;
let admin: string;
let asha: string;
let ravi: string;
let outsider: string;
let group: string;

beforeAll(async () => {
  db = await startTestDatabase();
  act = actions(db);
  [admin, asha, ravi, outsider] = await Promise.all(
    ["Admin", "Asha", "Ravi", "Outsider"].map((full_name) =>
      db.createUser({ full_name }),
    ),
  );
}, 60_000);
afterAll(() => db?.stop());
beforeEach(async () => {
  group = await db.createGroup(admin, [asha, ravi]);
});

describe("split types", () => {
  const percent = (a: number, b: number, inputs: Amounts) =>
    act.createExpense(
      admin,
      group,
      { [admin]: a + b },
      { [asha]: a, [ravi]: b },
      { splitType: "percentage", inputs },
    );
  const shares = (a: number, b: number, inputs: Amounts) =>
    act.createExpense(
      admin,
      group,
      { [admin]: a + b },
      { [asha]: a, [ravi]: b },
      { splitType: "shares", inputs },
    );

  it("keep the percentages and shares that were entered", async () => {
    const id = await percent(34, 66, { [asha]: 3333, [ravi]: 6667 });
    const { rows } = await db.admin.query(
      "SELECT user_id, input_value FROM public.expense_splits WHERE expense_id = $1",
      [id],
    );
    expect(
      Object.fromEntries(rows.map((row) => [row.user_id, row.input_value])),
    ).toEqual({ [asha]: 3333, [ravi]: 6667 });
    await shares(67, 33, { [asha]: 2, [ravi]: 1 });
  });

  it("must match the amounts, give or take the paisa that rounding adds", async () => {
    const mismatch = refused("23514");
    await expect(
      percent(50, 50, { [asha]: 3333, [ravi]: 6667 }),
    ).rejects.toMatchObject(mismatch);
    await expect(
      percent(1, 99, { [asha]: 0, [ravi]: 10000 }),
    ).rejects.toMatchObject(mismatch);
    await expect(
      percent(50, 50, { [asha]: 5000, [ravi]: 4999 }),
    ).rejects.toMatchObject(mismatch);
    await expect(
      shares(50, 50, { [asha]: 2, [ravi]: 1 }),
    ).rejects.toMatchObject(mismatch);
    await expect(
      act.createExpense(
        admin,
        group,
        { [admin]: 100 },
        { [asha]: 60, [ravi]: 40 },
        { splitType: "equal" },
      ),
    ).rejects.toMatchObject(mismatch);
    await act.createExpense(
      admin,
      group,
      { [admin]: 101 },
      { [asha]: 51, [ravi]: 50 },
      { splitType: "equal" },
    );
  });

  it("need a valid input value for each person, where the type has one", async () => {
    const invalid = refused("22023");
    await expect(percent(50, 50, { [asha]: 5000 })).rejects.toMatchObject(
      invalid,
    );
    await expect(
      shares(0, 100, { [asha]: 0, [ravi]: 1 }),
    ).rejects.toMatchObject(invalid);
    await expect(
      shares(50, 50, { [asha]: 1.5, [ravi]: 1.5 }),
    ).rejects.toMatchObject(invalid);
    await expect(
      act.createExpense(
        admin,
        group,
        { [admin]: 100 },
        { [asha]: 100 },
        { inputs: { [asha]: 1 } },
      ),
    ).rejects.toMatchObject(invalid);
  });
});

describe("editing expenses", () => {
  let expense: string;
  beforeEach(async () => {
    expense = await act.createExpense(
      asha,
      group,
      { [asha]: 900 },
      { [admin]: 300, [asha]: 300, [ravi]: 300 },
      { splitType: "equal" },
    );
  });

  it("refuses to overwrite a version the editor has not seen", async () => {
    const version = await act.version(expense);
    await act.updateExpense(
      admin,
      expense,
      { [asha]: 600 },
      { [ravi]: 600 },
      { version },
    );
    await expect(
      act.updateExpense(
        asha,
        expense,
        { [asha]: 700 },
        { [ravi]: 700 },
        { version },
      ),
    ).rejects.toMatchObject(refused("P0001", "edited_elsewhere"));
    expect(await act.balances(admin, group)).toEqual({
      [asha]: 600,
      [ravi]: -600,
    });
  });

  it("saves one of two edits made at the same moment and refuses the other", async () => {
    const version = await act.version(expense);
    const outcomes = await Promise.allSettled(
      [600, 700].map((amount) =>
        act.updateExpense(
          asha,
          expense,
          { [asha]: amount },
          { [ravi]: amount },
          { version },
        ),
      ),
    );
    expect(
      outcomes.filter(({ status }) => status === "fulfilled"),
    ).toHaveLength(1);
  });

  it("treats a retry of a saved edit as success, without another event", async () => {
    const version = await act.version(expense);
    const edit = () =>
      act.updateExpense(
        asha,
        expense,
        { [asha]: 600 },
        { [ravi]: 600 },
        { version },
      );
    await edit();
    const saved = await act.version(expense);
    await edit();
    expect(await act.version(expense)).toBe(saved);
    expect(
      (await act.events(group)).filter((type) => type === "expense_updated"),
    ).toHaveLength(1);
  });

  it("cannot change what a former member paid or owed, but can change everything else", async () => {
    await act.resolve(
      asha,
      (await act.pay(ravi, group, asha, 300)).id,
      "confirmed",
    );
    await act.leave(ravi, group);
    const former = refused("P0001", "former_member");
    await expect(
      act.updateExpense(
        asha,
        expense,
        { [asha]: 900 },
        { [admin]: 450, [asha]: 450 },
      ),
    ).rejects.toMatchObject(former);
    await expect(
      act.updateExpense(
        asha,
        expense,
        { [asha]: 900 },
        { [admin]: 200, [ravi]: 700 },
      ),
    ).rejects.toMatchObject(former);
    await expect(
      act.updateExpense(
        asha,
        expense,
        { [ravi]: 900 },
        { [admin]: 600, [ravi]: 300 },
      ),
    ).rejects.toMatchObject(former);
    await expect(act.voidExpense(asha, expense)).rejects.toMatchObject(former);
    await act.updateExpense(
      asha,
      expense,
      { [asha]: 1000 },
      { [admin]: 700, [ravi]: 300 },
      { description: "Dinner and taxi" },
    );
    expect(await act.balances(admin, group)).toEqual({
      [asha]: 700,
      [admin]: -700,
    });
  });

  it("cannot add someone who is not a member, even with a share of zero", async () => {
    const stranger = refused("23514", "participant_not_member");
    await expect(
      act.updateExpense(
        asha,
        expense,
        { [asha]: 900 },
        { [asha]: 900, [outsider]: 0 },
      ),
    ).rejects.toMatchObject(stranger);
    await expect(
      act.updateExpense(asha, expense, { [outsider]: 900 }, { [asha]: 900 }),
    ).rejects.toMatchObject(stranger);
    const [elsewhere] = [await db.createGroup(outsider)];
    await expect(
      act.createExpense(outsider, elsewhere, { [outsider]: 1 }, { [asha]: 1 }),
    ).rejects.toMatchObject(stranger);
  });

  it("can void an expense when it leaves a former member's balance alone", async () => {
    const own = await act.createExpense(
      admin,
      group,
      { [ravi]: 50, [admin]: 50 },
      { [ravi]: 50, [asha]: 50 },
    );
    await act.voidExpense(admin, expense);
    await act.leave(ravi, group);
    await act.voidExpense(admin, own);
    expect(await act.balances(admin, group)).toEqual({});
  });
});

describe("answering payments", () => {
  it("lets the recipient confirm or reject and the sender cancel, and nobody else", async () => {
    const { id } = await act.pay(asha, group, admin, 400);
    const wrongPerson = refused("42501", "not_payment_party");
    await expect(act.resolve(asha, id, "confirmed")).rejects.toMatchObject(
      wrongPerson,
    );
    await expect(act.resolve(asha, id, "rejected")).rejects.toMatchObject(
      wrongPerson,
    );
    await expect(act.resolve(admin, id, "cancelled")).rejects.toMatchObject(
      wrongPerson,
    );
    await expect(act.resolve(ravi, id, "confirmed")).rejects.toMatchObject(
      wrongPerson,
    );
    await expect(act.resolve(outsider, id, "confirmed")).rejects.toMatchObject({
      code: "P0002",
    });
    await expect(act.resolve(null, id, "confirmed")).rejects.toMatchObject(
      DENIED,
    );
    await expect(act.resolve(admin, id, "pending")).rejects.toMatchObject({
      code: "22023",
    });
    expect(await act.balances(admin, group)).toEqual({});
    expect(await act.resolve(admin, id, "confirmed")).toMatchObject({
      status: "confirmed",
      confirmed_at: expect.any(Date),
    });
    expect(await act.balances(admin, group)).toEqual({
      [asha]: 400,
      [admin]: -400,
    });
  });

  it("is final, and safe to repeat", async () => {
    for (const [status, by] of [
      ["confirmed", admin],
      ["rejected", admin],
      ["cancelled", asha],
    ] as const) {
      const { id } = await act.pay(asha, group, admin, 100);
      await act.resolve(by, id, status);
      expect(await act.resolve(by, id, status)).toMatchObject({ status });
      const next = status === "confirmed" ? "rejected" : "confirmed";
      await expect(act.resolve(admin, id, next)).rejects.toMatchObject(
        refused("P0001", "payment_resolved"),
      );
    }
    expect((await act.events(group)).slice(1)).toEqual([
      "payment_recorded",
      "payment_confirmed",
      "payment_recorded",
      "payment_rejected",
      "payment_recorded",
      "payment_cancelled",
    ]);
    expect(await act.balances(admin, group)).toEqual({
      [asha]: 100,
      [admin]: -100,
    });
  });

  it("has one outcome when confirm, reject and cancel arrive together", async () => {
    for (let round = 0; round < 10; round += 1) {
      const { id } = await act.pay(asha, group, admin, 100);
      const outcomes = await Promise.allSettled([
        act.resolve(admin, id, "confirmed"),
        act.resolve(admin, id, "rejected"),
        act.resolve(asha, id, "cancelled"),
      ]);
      expect(
        outcomes.filter(({ status }) => status === "fulfilled"),
      ).toHaveLength(1);
      expect(
        await act.count("public.activity_events WHERE entity_id = $1", [id]),
      ).toBe(2);
    }
  });

  it("counts one confirmation when it is sent several times at once", async () => {
    const { id } = await act.pay(asha, group, admin, 100);
    await Promise.all(
      [1, 2, 3, 4].map(() => act.resolve(admin, id, "confirmed")),
    );
    expect(await act.balances(admin, group)).toEqual({
      [asha]: 100,
      [admin]: -100,
    });
    expect(
      await act.count("public.activity_events WHERE entity_id = $1", [id]),
    ).toBe(2);
  });
});

describe("recording money received", () => {
  it("counts at once, for whoever received it", async () => {
    await act.createExpense(asha, group, { [asha]: 500 }, { [ravi]: 500 });
    expect(await act.receive(asha, group, ravi, 300)).toMatchObject({
      from_user_id: ravi,
      to_user_id: asha,
      created_by: asha,
      status: "confirmed",
      confirmed_at: expect.any(Date),
    });
    expect(await act.balances(admin, group)).toEqual({
      [asha]: 200,
      [ravi]: -200,
    });
  });

  it("appears in the activity as one confirmed payment from the sender", async () => {
    const { id } = await act.receive(asha, group, ravi, 300);
    const events = await db.as(
      ravi,
      "SELECT event_type, entity_id, actor_name, subject_name FROM public.get_activity($1) LIMIT 1",
      [group],
    );
    expect(events).toEqual([
      {
        event_type: "payment_confirmed",
        entity_id: id,
        actor_name: "Asha",
        subject_name: "Ravi",
      },
    ]);
    expect(
      await act.count("public.activity_events WHERE entity_id = $1", [id]),
    ).toBe(1);
  });

  it("is final", async () => {
    const { id } = await act.receive(asha, group, ravi, 300);
    for (const [person, answer] of [
      [asha, "rejected"],
      [ravi, "cancelled"],
    ] as const)
      await expect(act.resolve(person, id, answer)).rejects.toMatchObject(
        refused("P0001", "payment_resolved"),
      );
  });

  it("saves a retry once, and refuses the same request ID for anything else", async () => {
    const requestId = randomUUID();
    const saved = await Promise.all(
      [1, 2, 3].map(() => act.receive(asha, group, ravi, 300, requestId)),
    );
    expect(new Set(saved.map(({ id }) => id)).size).toBe(1);
    const reused = refused("22023", "request_reused");
    await expect(
      act.receive(asha, group, ravi, 301, requestId),
    ).rejects.toMatchObject(reused);
    await expect(
      act.receive(asha, group, admin, 300, requestId),
    ).rejects.toMatchObject(reused);
    await expect(
      act.pay(asha, group, ravi, 300, requestId),
    ).rejects.toMatchObject(reused);
    expect(await act.balances(admin, group)).toEqual({
      [ravi]: 300,
      [asha]: -300,
    });
  });

  it("needs two different current members and a real amount", async () => {
    const stranger = refused("23514", "sender_not_member");
    await expect(act.receive(asha, group, outsider, 300)).rejects.toMatchObject(
      stranger,
    );
    await expect(act.receive(asha, group, asha, 300)).rejects.toMatchObject(
      stranger,
    );
    await expect(act.receive(outsider, group, asha, 300)).rejects.toMatchObject(
      refused("42501", "not_member"),
    );
    await expect(act.receive(null, group, asha, 300)).rejects.toMatchObject(
      DENIED,
    );
    for (const amount of [0, -5])
      await expect(
        act.receive(asha, group, ravi, amount),
      ).rejects.toMatchObject({ code: "23514" });
    await act.archive(admin, group);
    await expect(act.receive(asha, group, ravi, 300)).rejects.toMatchObject(
      refused("P0001", "group_archived"),
    );
  });
});

describe("balances", () => {
  let state = 20261226;
  const random = (max: number) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state % max;
  };

  it("are the same from the database and from @chillar/core", async () => {
    const people = [admin, asha, ravi];
    for (let round = 0; round < 12; round += 1) {
      const groupId = await db.createGroup(admin, [asha, ravi]);
      const expenses: Expense[] = [];
      const payments: ProposedSettlement[] = [];
      for (let index = 0; index < 6; index += 1) {
        const total = 1 + random(1_000_000);
        const first = random(10_001);
        const weights = people.map(() => 1 + random(9));
        const [splitType, splits, inputs] = [
          () => ["equal", splitEqually(total, people), undefined] as const,
          () =>
            [
              "shares",
              splitByShares(
                total,
                people.map((userId, i) => ({ userId, shares: weights[i] })),
              ),
              Object.fromEntries(
                people.map((userId, i) => [userId, weights[i]]),
              ),
            ] as const,
          () =>
            [
              "percentage",
              splitByPercentage(total, [
                { userId: asha, percentage: (first / 100).toFixed(2) },
                {
                  userId: ravi,
                  percentage: ((10_000 - first) / 100).toFixed(2),
                },
              ]),
              { [asha]: first, [ravi]: 10_000 - first },
            ] as const,
        ][random(3)]();
        const paidByFirst = random(total);
        const payers = [
          { userId: admin, amountPaid: total - paidByFirst },
          { userId: ravi, amountPaid: paidByFirst },
        ].filter(({ amountPaid }) => amountPaid > 0);
        const id = await act.createExpense(
          asha,
          groupId,
          Object.fromEntries(
            payers.map(({ userId, amountPaid }) => [userId, amountPaid]),
          ),
          Object.fromEntries(
            splits.map(({ userId, amountOwed }) => [userId, amountOwed]),
          ),
          { splitType, inputs },
        );
        const voided = random(4) === 0;
        if (voided) await act.voidExpense(asha, id);
        expenses.push({
          id,
          totalAmount: total,
          currency: "INR",
          payers,
          splits,
          status: voided ? "voided" : "active",
        });

        const [from, to] = [
          people[index % 3],
          people[(index + 1 + random(2)) % 3],
        ];
        const payment = await act.pay(from, groupId, to, 1 + random(500_000));
        const status = ["confirmed", "rejected", "cancelled", "pending"][
          random(4)
        ];
        if (status !== "pending")
          await act.resolve(
            status === "cancelled" ? from : to,
            payment.id,
            status,
          );
        if (status === "confirmed")
          payments.push({
            id: payment.id,
            fromUserId: from,
            toUserId: to,
            amount: payment.amount_paise,
            status,
          });
      }
      const expected = applyConfirmedSettlements(
        calculateBalances(expenses),
        payments,
      ).filter(({ balance }) => balance !== 0);
      const actual = await act.balances(asha, groupId);
      expect(actual).toEqual(
        Object.fromEntries(
          expected.map(({ userId, balance }) => [userId, balance]),
        ),
      );
      expect(Object.values(actual).reduce((sum, value) => sum + value, 0)).toBe(
        0,
      );
      for (const person of people) {
        const overview = (
          await db.as(person, "SELECT * FROM public.get_group_overviews()")
        ).find(({ group_id }) => group_id === groupId);
        expect(overview!.balance_paise).toBe(actual[person] ?? 0);
      }
    }
  });

  it("include everyone who was ever in the group, and are hidden from everyone else", async () => {
    await act.leave(ravi, group);
    const rows = await db.as(
      admin,
      "SELECT * FROM public.get_group_balances($1)",
      [group],
    );
    expect(rows.map(({ user_id }) => user_id).sort()).toEqual(
      [admin, asha, ravi].sort(),
    );
    for (const person of [ravi, outsider]) {
      await expect(act.balances(person, group)).rejects.toMatchObject(
        refused("42501", "not_member"),
      );
    }
    await expect(act.balances(null, group)).rejects.toMatchObject(DENIED);
  });

  it("come with a summary of each of the caller's groups", async () => {
    const person = await db.createUser();
    const mine = await db.createGroup(person, [asha]);
    await act.createExpense(person, mine, { [person]: 500 }, { [asha]: 500 });
    await act.pay(asha, mine, person, 200);
    expect(
      await db.as(person, "SELECT * FROM public.get_group_overviews()"),
    ).toEqual([
      {
        group_id: mine,
        name: "Test group",
        description: null,
        group_type: "other",
        created_at: expect.any(Date),
        archived_at: null,
        role: "admin",
        member_count: 2,
        balance_paise: 500,
        payments_to_confirm: 1,
        last_activity_at: expect.any(Date),
      },
    ]);
    expect(
      await db.as(
        outsider,
        "SELECT * FROM public.get_group_overviews() WHERE group_id = $1",
        [mine],
      ),
    ).toEqual([]);
  });
});

describe("activity feed", () => {
  const feed = (
    as: string | null,
    groupId: string | null,
    before: number | null = null,
    limit = 20,
  ) =>
    db.as(as, "SELECT * FROM public.get_activity($1, $2, $3)", [
      groupId,
      before,
      limit,
    ]);

  it("names the people involved, including those who have left", async () => {
    const { id } = await act.pay(asha, group, ravi, 500);
    await act.resolve(ravi, id, "rejected");
    await act.remove(admin, group, asha);
    const names = (await feed(admin, group)).map(
      ({ event_type, actor_name, subject_name }) => [
        event_type,
        actor_name,
        subject_name,
      ],
    );
    expect(names).toEqual([
      ["member_removed", "Admin", "Asha"],
      ["payment_rejected", "Ravi", "Asha"],
      ["payment_recorded", "Asha", "Ravi"],
      ["group_created", "Admin", null],
    ]);
  });

  it("pages through every event once, newest first, across groups", async () => {
    const person = await db.createUser();
    const groups = await Promise.all(
      [1, 2].map(() => db.createGroup(person, [asha])),
    );
    for (let index = 0; index < 9; index += 1)
      await act.createExpense(
        person,
        groups[index % 2],
        { [person]: 100 },
        { [asha]: 100 },
      );
    const seen: number[] = [];
    for (let before: number | null = null; ;) {
      const page = await feed(person, null, before, 4);
      seen.push(...page.map(({ id }) => id));
      if (page.length < 4) break;
      before = page[3].id;
    }
    expect(seen).toHaveLength(11);
    expect(seen).toEqual([...new Set(seen)].sort((a, b) => b - a));
    expect(
      (await feed(person, groups[0], null, 100)).every(
        ({ group_id }) => group_id === groups[0],
      ),
    ).toBe(true);
  });

  it("is private to active members", async () => {
    await act.leave(ravi, group);
    await expect(feed(ravi, group)).rejects.toMatchObject(
      refused("42501", "not_member"),
    );
    await expect(feed(outsider, group)).rejects.toMatchObject(
      refused("42501", "not_member"),
    );
    await expect(feed(null, null)).rejects.toMatchObject(DENIED);
    expect(
      (await feed(ravi, null, null, 100)).some(
        ({ group_id }) => group_id === group,
      ),
    ).toBe(false);
  });

  it("records nothing for a change that failed", async () => {
    const before = await act.events(group);
    const failures = [
      act.createExpense(asha, group, { [asha]: 100 }, { [admin]: 99 }),
      act.pay(asha, group, asha, 100),
      act.remove(asha, group, ravi),
      act.setRole(admin, group, admin, "member"),
      act.resolve(asha, randomUUID(), "confirmed"),
    ];
    for (const { status } of await Promise.allSettled(failures))
      expect(status).toBe("rejected");
    expect(await act.events(group)).toEqual(before);
  });
});
