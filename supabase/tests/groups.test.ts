import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { startTestDatabase, type TestDatabase } from "./harness";
import { actions, DENIED, refused } from "./helpers";

let db: TestDatabase;
let act: ReturnType<typeof actions>;
let admin: string;
let asha: string;
let ravi: string;
let outsider: string;
let group: string;

const newUsers = (count: number) =>
  Promise.all(Array.from({ length: count }, () => db.createUser()));

beforeAll(async () => {
  db = await startTestDatabase();
  act = actions(db);
  [admin, asha, ravi, outsider] = await newUsers(4);
}, 60_000);
afterAll(() => db?.stop());
beforeEach(async () => {
  group = await db.createGroup(admin, [asha, ravi]);
  // Joining order decides who takes over as admin.
  await db.admin.query(
    "UPDATE public.group_members SET joined_at = now() - interval '1 day' WHERE group_id = $1 AND user_id = $2",
    [group, ravi],
  );
});

describe("creating and editing groups", () => {
  const create = (requestId: string, name = "Goa") =>
    db
      .as(admin, "SELECT public.create_group($1, NULL, 'trip', $2) AS id", [
        name,
        requestId,
      ])
      .then(([{ id }]) => id);

  it("creates one group for concurrent and repeated requests with the same ID", async () => {
    const requestId = randomUUID();
    const ids = await Promise.all([1, 2, 3, 4].map(() => create(requestId)));
    ids.push(await create(requestId));
    expect(new Set(ids).size).toBe(1);
    expect(await act.events(ids[0])).toEqual(["group_created"]);
    expect(
      await act.count("public.groups WHERE id = $1 AND group_type = 'trip'", [
        ids[0],
      ]),
    ).toBe(1);
    await expect(create(requestId, "Manali")).rejects.toMatchObject(
      refused("22023", "request_reused"),
    );
  });

  it("still accepts the arguments the released app sends", async () => {
    const [{ id }] = await db.as(
      admin,
      "SELECT public.create_group(p_name => 'Old app', p_description => 'x') AS id",
    );
    expect(
      await act.count("public.groups WHERE id = $1 AND group_type = 'other'", [
        id,
      ]),
    ).toBe(1);
  });

  it("lets only an admin edit the details, within the same limits as creation", async () => {
    const update = (as: string | null, name: string, type = "home") =>
      db.as(as, "SELECT public.update_group($1, $2, ' Flat ', $3)", [
        group,
        name,
        type,
      ]);
    await update(admin, " Flatmates ");
    expect(
      (
        await db.admin.query(
          "SELECT name, description, group_type FROM public.groups WHERE id = $1",
          [group],
        )
      ).rows,
    ).toEqual([{ name: "Flatmates", description: "Flat", group_type: "home" }]);
    await expect(update(asha, "Mine")).rejects.toMatchObject(
      refused("42501", "not_admin"),
    );
    await expect(update(outsider, "Mine")).rejects.toMatchObject(
      refused("42501", "not_member"),
    );
    await expect(update(null, "Mine")).rejects.toMatchObject(DENIED);
    await expect(update(admin, "x".repeat(61))).rejects.toMatchObject({
      code: "22023",
    });
    await expect(update(admin, "Fine", "party")).rejects.toMatchObject({
      code: "22023",
    });
  });
});

describe("leaving and removal", () => {
  it("is refused while the person owes or is owed money, and allowed once settled", async () => {
    await act.createExpense(admin, group, { [admin]: 1000 }, { [asha]: 1000 });
    await expect(act.leave(asha, group)).rejects.toMatchObject(
      refused("P0001", "unsettled_balance"),
    );
    await expect(act.leave(admin, group)).rejects.toMatchObject(
      refused("P0001", "unsettled_balance"),
    );
    await expect(act.remove(admin, group, asha)).rejects.toMatchObject(
      refused("P0001", "unsettled_balance"),
    );
    const { id } = await act.pay(asha, group, admin, 1000);
    await expect(act.leave(asha, group)).rejects.toMatchObject(
      refused("P0001", "unsettled_balance"),
    );
    await act.resolve(admin, id, "confirmed");
    await act.leave(asha, group);
    expect(await act.member(group, asha)).toEqual({
      role: "member",
      status: "left",
    });
    expect(
      await act.count("public.expense_splits WHERE user_id = $1", [asha]),
    ).toBeGreaterThan(0);
  });

  it("is refused while a payment to or from the person is pending", async () => {
    const { id } = await act.pay(asha, group, ravi, 500);
    await expect(act.leave(asha, group)).rejects.toMatchObject(
      refused("P0001", "pending_payments"),
    );
    await expect(act.remove(admin, group, ravi)).rejects.toMatchObject(
      refused("P0001", "pending_payments"),
    );
    await act.resolve(asha, id, "cancelled");
    await act.leave(asha, group);
    await act.remove(admin, group, ravi);
    expect(await act.events(group)).toEqual([
      "group_created",
      "payment_recorded",
      "payment_cancelled",
      "member_left",
      "member_removed",
    ]);
  });

  it("can be repeated without an error or a second event", async () => {
    await act.leave(asha, group);
    await act.leave(asha, group);
    await act.remove(admin, group, ravi);
    await act.remove(admin, group, ravi);
    expect(await act.events(group)).toEqual([
      "group_created",
      "member_left",
      "member_removed",
    ]);
  });

  it("hides the group from people who left but keeps their name for the others", async () => {
    await act.leave(asha, group);
    expect(
      await db.as(asha, "SELECT id FROM public.groups WHERE id = $1", [group]),
    ).toEqual([]);
    expect(
      await db.as(admin, "SELECT id FROM public.profiles WHERE id = $1", [
        asha,
      ]),
    ).toEqual([{ id: asha }]);
  });

  it("lets only admins remove people, and not themselves", async () => {
    await expect(act.remove(asha, group, ravi)).rejects.toMatchObject(
      refused("42501", "not_admin"),
    );
    await expect(act.remove(outsider, group, ravi)).rejects.toMatchObject(
      refused("42501", "not_member"),
    );
    await expect(act.remove(admin, group, admin)).rejects.toMatchObject({
      code: "22023",
    });
    await expect(act.remove(admin, group, outsider)).rejects.toMatchObject(
      refused("P0002", "member_not_found"),
    );
    await expect(act.leave(outsider, group)).rejects.toMatchObject(
      refused("42501", "not_member"),
    );
    await expect(act.leave(null, group)).rejects.toMatchObject(DENIED);
  });

  it("makes the longest-standing member admin when the last admin leaves", async () => {
    await act.leave(admin, group);
    expect(await act.member(group, ravi)).toEqual({
      role: "admin",
      status: "active",
    });
    expect(await act.member(group, asha)).toEqual({
      role: "member",
      status: "active",
    });
    expect((await act.events(group)).slice(-2)).toEqual([
      "member_left",
      "member_role_changed",
    ]);
  });

  it("changes nobody's role when another admin remains or nobody is left", async () => {
    await act.setRole(admin, group, asha, "admin");
    await act.leave(admin, group);
    expect((await act.member(group, ravi)).role).toBe("member");
    const alone = await db.createGroup(admin);
    await act.leave(admin, alone);
    expect(await act.events(alone)).toEqual(["group_created", "member_left"]);
  });

  it("never leaves a group without an admin when both admins leave at once", async () => {
    await act.setRole(admin, group, asha, "admin");
    await Promise.all([act.leave(admin, group), act.leave(asha, group)]);
    expect(await act.member(group, ravi)).toEqual({
      role: "admin",
      status: "active",
    });
  });

  it("never lets someone leave with a debt when an expense is added at the same moment", async () => {
    for (let round = 0; round < 15; round += 1) {
      const groupId = await db.createGroup(admin, [asha]);
      const outcomes = await Promise.allSettled([
        act.createExpense(admin, groupId, { [admin]: 100 }, { [asha]: 100 }),
        act.leave(asha, groupId),
      ]);
      expect(
        outcomes.filter(({ status }) => status === "fulfilled"),
      ).toHaveLength(1);
      const left = (await act.member(groupId, asha)).status === "left";
      expect(await act.balances(admin, groupId)).toEqual(
        left ? {} : { [admin]: 100, [asha]: -100 },
      );
    }
  });
});

describe("roles", () => {
  it("can be changed by admins only, once per change", async () => {
    await expect(act.setRole(asha, group, asha, "admin")).rejects.toMatchObject(
      refused("42501", "not_admin"),
    );
    await act.setRole(admin, group, asha, "admin");
    await act.setRole(admin, group, asha, "admin");
    await act.setRole(asha, group, admin, "member");
    expect(await act.member(group, admin)).toEqual({
      role: "member",
      status: "active",
    });
    expect(await act.events(group)).toEqual([
      "group_created",
      "member_role_changed",
      "member_role_changed",
    ]);
    await expect(act.setRole(asha, group, ravi, "owner")).rejects.toMatchObject(
      { code: "22023" },
    );
    await expect(
      act.setRole(asha, group, outsider, "admin"),
    ).rejects.toMatchObject(refused("P0002", "member_not_found"));
  });

  it("keep at least one admin, also when two admins demote each other at once", async () => {
    await expect(
      act.setRole(admin, group, admin, "member"),
    ).rejects.toMatchObject(refused("P0001", "last_admin"));
    await act.setRole(admin, group, asha, "admin");
    await Promise.allSettled([
      act.setRole(admin, group, asha, "member"),
      act.setRole(asha, group, admin, "member"),
    ]);
    expect(
      await act.count(
        "public.group_members WHERE group_id = $1 AND status = 'active' AND role = 'admin'",
        [group],
      ),
    ).toBe(1);
  });
});

describe("archiving", () => {
  it("needs a settled group and an admin", async () => {
    const expense = await act.createExpense(
      admin,
      group,
      { [admin]: 1000 },
      { [asha]: 1000 },
    );
    await expect(act.archive(admin, group)).rejects.toMatchObject(
      refused("P0001", "unsettled_balance"),
    );
    await act.voidExpense(admin, expense);
    const { id } = await act.pay(asha, group, ravi, 500);
    await expect(act.archive(admin, group)).rejects.toMatchObject(
      refused("P0001", "pending_payments"),
    );
    await act.resolve(ravi, id, "rejected");
    await expect(act.archive(asha, group)).rejects.toMatchObject(
      refused("42501", "not_admin"),
    );
    await act.archive(admin, group);
  });

  it("makes the group read-only until it is unarchived", async () => {
    const expense = await act.createExpense(
      admin,
      group,
      { [admin]: 1000 },
      { [admin]: 1000 },
    );
    const { token } = await act.invite(admin, group);
    await act.archive(admin, group);
    await act.archive(admin, group);
    const archived = refused("P0001", "group_archived");
    await expect(
      act.createExpense(admin, group, { [admin]: 1 }, { [asha]: 1 }),
    ).rejects.toMatchObject(archived);
    await expect(
      act.updateExpense(admin, expense, { [admin]: 2 }, { [admin]: 2 }),
    ).rejects.toMatchObject(archived);
    await expect(act.voidExpense(admin, expense)).rejects.toMatchObject(
      archived,
    );
    await expect(act.pay(asha, group, admin, 1)).rejects.toMatchObject(
      archived,
    );
    await expect(act.invite(admin, group)).rejects.toMatchObject(archived);
    await expect(act.accept(outsider, token)).rejects.toMatchObject(archived);
    await expect(act.remove(admin, group, asha)).rejects.toMatchObject(
      archived,
    );
    await expect(
      act.setRole(admin, group, asha, "admin"),
    ).rejects.toMatchObject(archived);
    await expect(
      db.as(admin, "SELECT public.update_group($1, 'New', NULL, 'trip')", [
        group,
      ]),
    ).rejects.toMatchObject(archived);
    expect(
      await db.as(asha, "SELECT id FROM public.expenses WHERE id = $1", [
        expense,
      ]),
    ).toEqual([{ id: expense }]);
    await act.leave(ravi, group);
    await act.archive(admin, group, false);
    expect(await act.accept(outsider, token)).toBe(group);
    expect(await act.events(group)).toEqual([
      "group_created",
      "expense_created",
      "group_archived",
      "member_left",
      "group_unarchived",
      "member_joined",
    ]);
  });
});

describe("invitations", () => {
  const preview = (as: string | null, token: string) =>
    db.as(as, "SELECT * FROM public.get_invite_preview($1)", [token]);

  it("let one person in, once, however often that person retries", async () => {
    const { token } = await act.invite(admin, group);
    const [first, second] = await newUsers(2);
    expect(
      await Promise.all([1, 2, 3].map(() => act.accept(first, token))),
    ).toEqual([group, group, group]);
    expect(await act.accept(first, token)).toBe(group);
    await expect(act.accept(second, token)).rejects.toMatchObject(
      refused("P0001", "invite_used"),
    );
    expect(await act.member(group, first)).toEqual({
      role: "member",
      status: "active",
    });
    expect(
      (await act.events(group)).filter((type) => type === "member_joined"),
    ).toHaveLength(1);
  });

  it("let several people in, each account once, up to the chosen limit", async () => {
    const { invite_id, token } = await act.invite(admin, group, 168, 2);
    const [first, second, third] = await newUsers(3);
    await act.accept(first, token);
    await act.accept(first, token);
    // Leaving does not give the use back, neither to this person nor to the link.
    await act.leave(first, group);
    await expect(act.accept(first, token)).rejects.toMatchObject(
      refused("P0001", "invite_already_yours"),
    );
    await expect(preview(first, token)).rejects.toMatchObject(
      refused("P0001", "invite_already_yours"),
    );
    await act.accept(second, token);
    await expect(act.accept(third, token)).rejects.toMatchObject(
      refused("P0001", "invite_used"),
    );
    expect(
      await act.count("public.group_invites WHERE id = $1 AND uses_count = 2", [
        invite_id,
      ]),
    ).toBe(1);
    // A new link works for the person who left.
    await act.accept(first, (await act.invite(admin, group)).token);
  });

  it("never pass their limit when more people use one link at the same time", async () => {
    const { token } = await act.invite(admin, group, 168, 3);
    const outcomes = await Promise.allSettled(
      (await newUsers(8)).map((id) => act.accept(id, token)),
    );
    expect(
      outcomes.filter(({ status }) => status === "fulfilled"),
    ).toHaveLength(3);
  });

  it("can be revoked after some people have joined, and let in 20 at most", async () => {
    const { invite_id, token } = await act.invite(admin, group, 168, 5);
    const [first, second] = await newUsers(2);
    await act.accept(first, token);
    await db.as(admin, "SELECT public.revoke_group_invite($1)", [invite_id]);
    await expect(act.accept(second, token)).rejects.toMatchObject(
      refused("P0001", "invite_revoked"),
    );
    for (const uses of [0, 21])
      await expect(act.invite(admin, group, 168, uses)).rejects.toMatchObject({
        code: "22023",
      });
  });

  it("still let one person in when an older app does not say how many", async () => {
    const [{ invite_id }] = await db.as(
      admin,
      "SELECT * FROM public.create_group_invite(p_group_id => $1, p_expires_in_hours => 24)",
      [group],
    );
    expect(
      await act.count("public.group_invites WHERE id = $1 AND max_uses = 1", [
        invite_id,
      ]),
    ).toBe(1);
  });

  it("let only one of several people in when they use the link at the same time", async () => {
    const { token } = await act.invite(admin, group);
    const outcomes = await Promise.allSettled(
      (await newUsers(6)).map((id) => act.accept(id, token)),
    );
    expect(
      outcomes.filter(({ status }) => status === "fulfilled"),
    ).toHaveLength(1);
  });

  it("have long random tokens that are stored only as a hash", async () => {
    const invites = await Promise.all(
      Array.from({ length: 20 }, () => act.invite(admin, group)),
    );
    expect(new Set(invites.map(({ token }) => token)).size).toBe(20);
    for (const { invite_id, token } of invites) {
      expect(token).toMatch(/^[A-Za-z0-9_-]{32}$/);
      const { rows } = await db.admin.query(
        "SELECT token_hash FROM public.group_invites WHERE id = $1",
        [invite_id],
      );
      expect(JSON.stringify(rows)).not.toContain(token);
      // The stored value must not work as a token itself.
      await expect(
        act.accept(outsider, rows[0].token_hash),
      ).rejects.toMatchObject(refused("P0002", "invite_invalid"));
    }
    await expect(
      db.as(admin, "SELECT token_hash FROM public.group_invites"),
    ).rejects.toMatchObject(DENIED);
  });

  it("can be created, listed and revoked by admins only", async () => {
    const { invite_id, token } = await act.invite(admin, group);
    await expect(act.invite(asha, group)).rejects.toMatchObject(
      refused("42501", "not_admin"),
    );
    await expect(act.invite(outsider, group)).rejects.toMatchObject(
      refused("42501", "not_member"),
    );
    await expect(act.invite(null, group)).rejects.toMatchObject(DENIED);
    const list = (as: string) =>
      db.as(as, "SELECT id FROM public.group_invites WHERE group_id = $1", [
        group,
      ]);
    expect(await list(admin)).toEqual([{ id: invite_id }]);
    expect(await list(asha)).toEqual([]);
    const revoke = (as: string) =>
      db.as(as, "SELECT public.revoke_group_invite($1)", [invite_id]);
    await expect(revoke(asha)).rejects.toMatchObject(
      refused("P0002", "invite_invalid"),
    );
    await revoke(admin);
    await revoke(admin);
    await expect(act.accept(outsider, token)).rejects.toMatchObject(
      refused("P0001", "invite_revoked"),
    );
  });

  it("expire, within 30 days at most", async () => {
    const { invite_id, token } = await act.invite(admin, group, 1);
    await db.admin.query(
      "UPDATE public.group_invites SET expires_at = now() WHERE id = $1",
      [invite_id],
    );
    await expect(act.accept(outsider, token)).rejects.toMatchObject(
      refused("P0001", "invite_expired"),
    );
    await expect(preview(outsider, token)).rejects.toMatchObject(
      refused("P0001", "invite_expired"),
    );
    for (const hours of [0, -1, 721])
      await expect(act.invite(admin, group, hours)).rejects.toMatchObject({
        code: "22023",
      });
  });

  it("show the group only to someone holding the token, and its ID only to members", async () => {
    const { token } = await act.invite(admin, group);
    expect((await preview(outsider, token))[0]).toMatchObject({
      group_id: null,
      group_name: "Test group",
      member_count: 3,
      is_member: false,
    });
    expect((await preview(asha, token))[0]).toMatchObject({
      group_id: group,
      is_member: true,
    });
    await expect(preview(outsider, "guess")).rejects.toMatchObject(
      refused("P0002", "invite_invalid"),
    );
    await expect(preview(null, token)).rejects.toMatchObject(DENIED);
    await expect(act.accept(null, token)).rejects.toMatchObject(DENIED);
  });

  it("keep an admin's role, and are not used up, when a member opens one", async () => {
    const { invite_id, token } = await act.invite(admin, group);
    await act.accept(admin, token);
    expect((await act.member(group, admin)).role).toBe("admin");
    expect(
      await act.count("public.group_invites WHERE id = $1 AND uses_count = 0", [
        invite_id,
      ]),
    ).toBe(1);
  });

  it("stop working when their creator is no longer an admin", async () => {
    await act.setRole(admin, group, asha, "admin");
    const [byAsha, byAdmin] = [
      await act.invite(asha, group),
      await act.invite(admin, group),
    ];
    await act.setRole(admin, group, asha, "member");
    await expect(act.accept(outsider, byAsha.token)).rejects.toMatchObject(
      refused("P0001", "invite_revoked"),
    );
    await act.leave(admin, group);
    await expect(act.accept(outsider, byAdmin.token)).rejects.toMatchObject(
      refused("P0001", "invite_revoked"),
    );
  });

  it("bring back someone who left, but a removed person only with a newer invitation", async () => {
    const [before, spare] = [
      await act.invite(admin, group),
      await act.invite(admin, group),
    ];
    await act.leave(asha, group);
    await act.accept(asha, before.token);
    expect(await act.member(group, asha)).toEqual({
      role: "member",
      status: "active",
    });
    await act.remove(admin, group, asha);
    await expect(act.accept(asha, spare.token)).rejects.toMatchObject(
      refused("42501", "invite_removed_member"),
    );
    await act.accept(asha, (await act.invite(admin, group)).token);
    expect((await act.member(group, asha)).status).toBe("active");
  });

  it("never take a group past 20 active members when people join at the same time", async () => {
    const full = await db.createGroup(admin, await newUsers(18));
    const invites = await Promise.all(
      Array.from({ length: 5 }, () => act.invite(admin, full)),
    );
    const joiners = await newUsers(5);
    const outcomes = await Promise.allSettled(
      joiners.map((id, index) => act.accept(id, invites[index].token)),
    );
    expect(
      outcomes.filter(({ status }) => status === "fulfilled"),
    ).toHaveLength(1);
    for (const outcome of outcomes) {
      if (outcome.status === "rejected")
        expect(outcome.reason).toMatchObject(refused("23514", "group_full"));
    }
    expect(
      await act.count(
        "public.group_members WHERE group_id = $1 AND status = 'active'",
        [full],
      ),
    ).toBe(20);
    expect(
      await act.count(
        "public.group_invites WHERE group_id = $1 AND uses_count = 1",
        [full],
      ),
    ).toBe(1);
  });
});
