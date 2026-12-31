import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchDashboard } from "@/features/dashboard/services/dashboard.service";
import { createExpenseSubmission } from "@/features/expenses/utils/create-expense-submission";
import { fetchGroupDetail } from "@/features/groups/services/group-detail.service";
import { createGroupSubmission } from "@/features/groups/utils/create-group-submission";
import { fetchSettleUp } from "@/features/settlements/services/settle-up.service";
import { fetchActivity, type ActivityEvent } from "@/services/activity/activity.service";
import { fetchGroupBalances } from "@/services/balances/balance.service";
import { createExpense, updateExpense, voidExpense } from "@/services/expenses/expense.mutations";
import { fetchExpense, fetchExpensePage, fetchGroupExpenses } from "@/services/expenses/expense.repository";
import type { ExpenseReadModel } from "@/services/expenses/expense.types";
import { archiveGroup, createGroup, unarchiveGroup, updateGroup } from "@/services/groups/group.mutations";
import { fetchGroup, fetchGroupSummaries } from "@/services/groups/group.service";
import { acceptGroupInvite, createGroupInvite, fetchGroupInvites, fetchInvitePreview, revokeGroupInvite } from "@/services/groups/invite.service";
import { fetchGroupMembers, leaveGroup, removeGroupMember, setGroupMemberRole } from "@/services/groups/membership.service";
import type { Page } from "@/services/pagination";
import { fetchMyProfile, updateMyProfile } from "@/services/profiles/profile.service";
import { fetchPayment, fetchPaymentPage, fetchPendingPayments } from "@/services/settlements/payment.repository";
import { cancelSettlement, confirmSettlement, recordSettlement, rejectSettlement } from "@/services/settlements/settlement.service";
import { hasPostgrest, startTestApi, type TestApi } from "./api-harness";

const current = vi.hoisted(() => ({ client: undefined as unknown as Record<string, unknown> }));
vi.mock("@/utils/supabase", () => ({ supabase: new Proxy({}, { get: (_target, key: string) => {
  const value = current.client[key];
  return typeof value === "function" ? value.bind(current.client) : value;
} }) }));

let api: TestApi;
let alice: string;
let bob: string;
let charlie: string;
let david: string;
let mallory: string;

/** Everything after this call happens as that person, through the app's own services. */
function signIn(userId: string | null): void {
  current.client = api.clientFor(userId) as unknown as Record<string, unknown>;
}
async function as<T>(userId: string | null, operation: () => Promise<T>): Promise<T> {
  signIn(userId);
  return operation();
}
async function newGroup(...others: string[]): Promise<string> {
  const { groupId } = await as(alice, () => createGroup({ name: "Goa trip", type: "trip", clientRequestId: randomUUID() }));
  for (const person of others) {
    const { link } = await as(alice, () => createGroupInvite(groupId));
    await as(person, () => acceptGroupInvite(link));
  }
  signIn(alice);
  return groupId;
}
const equally = (...userIds: string[]) => ({ type: "equal" as const, participants: userIds.map((userId) => ({ userId })) });
const simpleExpense = (groupId: string, payer: string, amountPaise: number, ...participants: string[]) =>
  createExpense({ groupId, description: "Dinner", amountPaise, payers: [{ userId: payer, amount: amountPaise }], split: equally(...participants), clientRequestId: randomUUID() });
const balancesOf = async (groupId: string) =>
  Object.fromEntries((await fetchGroupBalances(groupId)).balances.map(({ userId, balance }) => [userId, balance]));
async function allPages<T>(fetchPage: (cursor: string | null) => Promise<Page<T>>): Promise<T[]> {
  const items: T[] = [];
  let cursor: string | null = null;
  do {
    const page: Page<T> = await fetchPage(cursor);
    items.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor !== null);
  return items;
}

// `npm run test:api` installs PostgREST first. Plain `npm test` reports these as skipped without it.
describe.skipIf(!hasPostgrest)("services against a real API", () => {
  beforeAll(async () => {
    api = await startTestApi();
    [alice, bob, charlie, david, mallory] = await Promise.all(
      ["Alice", "Bob", "Charlie", "David", "Mallory"].map((full_name) => api.db.createUser({ full_name, picture: "https://example.test/a.png" })),
    );
  }, 60_000);
  afterAll(() => api?.stop());
  beforeEach(() => signIn(alice));

  it("completes the acceptance scenario", async () => {
    // 1-3. Alice creates a group, becomes its admin, and the others join through invitations.
    const { groupId } = await createGroup({ name: "Dinner club", type: "friends", clientRequestId: randomUUID() });
    expect(await fetchGroupMembers(groupId)).toMatchObject([{ userId: alice, name: "Alice", role: "admin", status: "active" }]);
    for (const person of [bob, charlie, david]) {
      const { link } = await as(alice, () => createGroupInvite(groupId));
      expect(await as(person, () => fetchInvitePreview(link))).toMatchObject({ groupName: "Dinner club", invitedByName: "Alice", isMember: false, groupId: null });
      expect(await acceptGroupInvite(link)).toEqual({ groupId });
      expect(await acceptGroupInvite(link)).toEqual({ groupId });
    }
    expect(await fetchGroupMembers(groupId)).toHaveLength(4);

    // 4-8. INR 1,600, of which Bob paid 300 and Charlie 1,300, shared equally by all four.
    const expense = await as(alice, () => createExpense({
      groupId, description: "Dinner", amountPaise: 160_000, clientRequestId: randomUUID(),
      payers: [{ userId: bob, amount: 30_000 }, { userId: charlie, amount: 130_000 }],
      split: equally(alice, bob, charlie, david),
    }));
    expect(expense.core.splits.map(({ amountOwed }) => amountOwed)).toEqual([40_000, 40_000, 40_000, 40_000]);
    const before = { [alice]: -40_000, [bob]: -10_000, [charlie]: 90_000, [david]: -40_000 };
    expect(await balancesOf(groupId)).toEqual(before);

    // 9. Following every suggestion would settle everyone.
    const { debts } = await fetchGroupBalances(groupId);
    const settled = { ...before };
    for (const { fromUserId, toUserId, amount } of debts) {
      settled[fromUserId] += amount;
      settled[toUserId] -= amount;
    }
    expect(debts).toHaveLength(3);
    expect(Object.values(settled)).toEqual([0, 0, 0, 0]);

    // 10-11. Alice records a payment. Nothing changes until Charlie confirms it.
    const payment = { groupId, toUserId: charlie, amountPaise: 40_000, method: "upi" as const, clientRequestId: randomUUID() };
    const recorded = await recordSettlement(payment);
    expect(recorded).toMatchObject({ status: "pending", from_user_id: alice, to_user_id: charlie });
    expect(await balancesOf(groupId)).toEqual(before);

    // 16. Sending the same request again records nothing new, before and after confirmation.
    expect((await recordSettlement(payment)).id).toBe(recorded.id);
    await expect(recordSettlement({ ...payment, amountPaise: 1 })).rejects.toMatchObject({ kind: "conflict", reason: "request_reused" });

    // 12-15. Charlie confirms.
    await expect(confirmSettlement(recorded.id)).rejects.toMatchObject({ kind: "permission", reason: "not_payment_party" });
    expect(await as(charlie, () => confirmSettlement(recorded.id))).toMatchObject({ status: "confirmed" });
    expect((await as(alice, () => recordSettlement(payment))).status).toBe("confirmed");
    const after = await balancesOf(groupId);
    expect(after).toEqual({ [alice]: 0, [bob]: -10_000, [charlie]: 50_000, [david]: -40_000 });
    expect(Object.values(after).reduce((sum, balance) => sum + balance, 0)).toBe(0);
    expect((await fetchPaymentPage(groupId)).items).toHaveLength(1);

    // 17. Mallory is signed in but not a member, and then nobody is signed in.
    for (const stranger of [mallory, null]) {
      signIn(stranger);
      const kind = "permission";
      await expect(fetchGroupBalances(groupId)).rejects.toMatchObject({ kind });
      await expect(simpleExpense(groupId, alice, 100, alice)).rejects.toMatchObject({ kind });
      await expect(recordSettlement({ ...payment, clientRequestId: randomUUID() })).rejects.toMatchObject({ kind });
      await expect(voidExpense(expense.id)).rejects.toMatchObject({ kind });
      await expect(fetchActivity({ groupId })).rejects.toMatchObject({ kind });
      await expect(createGroupInvite(groupId)).rejects.toMatchObject({ kind });
      await expect(removeGroupMember(groupId, bob)).rejects.toMatchObject({ kind });
      await expect(confirmSettlement(recorded.id)).rejects.toMatchObject({ kind: expect.stringMatching(/permission|not_found/) });
    }
    signIn(mallory);
    expect(await fetchGroup(groupId)).toBeNull();
    expect(await fetchGroupMembers(groupId)).toEqual([]);
    expect(await fetchGroupExpenses(groupId)).toEqual([]);
    expect(await fetchExpense(expense.id)).toBeNull();
    expect(await fetchPayment(recorded.id)).toBeNull();
    expect(await fetchGroupSummaries()).toEqual([]);

    // 18. The feed tells the whole story, once.
    const { items } = await as(david, () => fetchActivity({ groupId }));
    expect(items.map(({ type, actor, subject, amountPaise }) => [type, actor?.name, subject?.name, amountPaise])).toEqual([
      ["payment_confirmed", "Charlie", "Alice", 40_000],
      ["payment_recorded", "Alice", "Charlie", 40_000],
      ["expense_created", "Alice", undefined, 160_000],
      ["member_joined", "David", "David", null],
      ["member_joined", "Charlie", "Charlie", null],
      ["member_joined", "Bob", "Bob", null],
      ["group_created", "Alice", undefined, null],
    ]);
  });

  it("edits an expense from what was entered, and refuses an outdated edit", async () => {
    const groupId = await newGroup(bob, charlie);
    const created = await as(bob, () => createExpense({
      groupId, description: "Cab", amountPaise: 1000, clientRequestId: randomUUID(), notes: " Airport ",
      payers: [{ userId: bob, amount: 1000 }],
      split: { type: "percentage", participants: [{ userId: alice, percentage: "33.33" }, { userId: charlie, percentage: "66.67" }] },
    }));
    expect(created.notes).toBe("Airport");
    const toForm = (expense: ExpenseReadModel) => ({
      expenseId: expense.id, expectedUpdatedAt: expense.updatedAt, description: expense.description, notes: expense.notes,
      amountPaise: expense.core.totalAmount, split: expense.split,
      payers: expense.core.payers.map(({ userId, amountPaid }) => ({ userId, amount: amountPaid })),
    });
    // Reading and saving without a change alters nothing, whatever the split type.
    expect(await updateExpense(toForm(created))).toEqual(created);

    const form = { ...toForm(created), amountPaise: 2000, payers: [{ userId: bob, amount: 2000 }] };
    const edited = await updateExpense(form);
    expect(edited.core.splits.map(({ amountOwed }) => amountOwed).sort()).toEqual([1333, 667]);
    expect((await updateExpense(form)).updatedAt).toBe(edited.updatedAt);
    await expect(as(alice, () => updateExpense({ ...toForm(created), description: "Taxi" }))).rejects.toMatchObject({ kind: "conflict", reason: "edited_elsewhere" });
    await expect(as(charlie, () => updateExpense(toForm(edited)))).rejects.toMatchObject({ kind: "permission", reason: "not_expense_manager" });
    expect(await balancesOf(groupId)).toEqual({ [alice]: -667, [bob]: 2000, [charlie]: -1333 });

    await as(alice, () => voidExpense(created.id));
    await voidExpense(created.id);
    expect(await balancesOf(groupId)).toEqual({ [alice]: 0, [bob]: 0, [charlie]: 0 });
    await expect(updateExpense(toForm(edited))).rejects.toMatchObject({ reason: "already_voided" });
    expect(await fetchGroupExpenses(groupId)).toEqual([]);
    expect((await fetchExpensePage(groupId, { includeVoided: true })).items).toMatchObject([{ id: created.id, voidedBy: alice }]);
  });

  it("creates one expense when requests with the same ID arrive together", async () => {
    const groupId = await newGroup(bob);
    const input = {
      groupId, description: "Tea", amountPaise: 300, clientRequestId: randomUUID(),
      payers: [{ userId: alice, amount: 300 }],
      split: { type: "shares" as const, participants: [{ userId: alice, shares: 1 }, { userId: bob, shares: 2 }] },
    };
    const results = await Promise.all([1, 2, 3, 4].map(() => createExpense(input)));
    expect(new Set(results.map(({ id }) => id)).size).toBe(1);
    expect(results[0].split).toEqual(input.split);
    expect(await balancesOf(groupId)).toEqual({ [alice]: 200, [bob]: -200 });
  });

  it("keeps rejected and cancelled payments out of balances, and lists what is waiting", async () => {
    const groupId = await newGroup(bob);
    await simpleExpense(groupId, alice, 1000, bob);
    signIn(bob);
    const pay = () => recordSettlement({ groupId, toUserId: alice, amountPaise: 1000, clientRequestId: randomUUID() });
    const [first, second] = [await pay(), await pay()];
    const waiting = await fetchPendingPayments();
    expect(waiting.toConfirm).toEqual([]);
    expect(waiting.waiting).toMatchObject([{ id: second.id, recipient: { full_name: "Alice" }, groups: { name: "Goa trip" } }, { id: first.id }]);

    signIn(alice);
    expect((await fetchPendingPayments()).toConfirm.map(({ sender }) => sender?.full_name)).toEqual(["Bob", "Bob"]);
    expect((await fetchGroupSummaries()).find(({ group }) => group.id === groupId)).toMatchObject({ balance: 1000, paymentsToConfirm: 2, role: "admin", memberCount: 2 });
    await rejectSettlement(first.id);
    await expect(confirmSettlement(first.id)).rejects.toMatchObject({ kind: "conflict", reason: "payment_resolved" });
    await as(bob, () => cancelSettlement(second.id));
    expect(await balancesOf(groupId)).toEqual({ [alice]: 1000, [bob]: -1000 });
    expect(await fetchPaymentPage(groupId, { status: "cancelled" })).toMatchObject({ items: [{ id: second.id }], nextCursor: null });
  });

  it("manages members, invitations and archiving", async () => {
    const groupId = await newGroup(bob, charlie);
    const expense = await simpleExpense(groupId, alice, 1000, bob);
    await expect(as(bob, () => leaveGroup(groupId))).rejects.toMatchObject({ kind: "conflict", reason: "unsettled_balance" });
    await expect(as(alice, () => archiveGroup(groupId))).rejects.toMatchObject({ reason: "unsettled_balance" });
    await voidExpense(expense.id);
    await as(bob, () => leaveGroup(groupId));
    expect(await as(alice, () => fetchGroupMembers(groupId))).toHaveLength(2);
    expect((await fetchGroupMembers(groupId, { includeFormer: true })).find(({ userId }) => userId === bob)).toMatchObject({ name: "Bob", status: "left" });

    const { id, link } = await createGroupInvite(groupId, { expiresInHours: 24 });
    await revokeGroupInvite(id);
    expect((await fetchGroupInvites(groupId)).map(({ status }) => status)).toEqual(["revoked", "used", "used"]);
    await expect(as(mallory, () => acceptGroupInvite(link))).rejects.toMatchObject({ kind: "conflict", reason: "invite_revoked" });
    await expect(as(mallory, () => acceptGroupInvite("x".repeat(32)))).rejects.toMatchObject({ kind: "not_found", reason: "invite_invalid" });

    signIn(alice);
    await updateGroup({ groupId, name: "Goa 2027", type: "friends" });
    expect(await fetchGroup(groupId)).toMatchObject({ name: "Goa 2027", description: null, type: "friends", archivedAt: null });
    await archiveGroup(groupId);
    await expect(simpleExpense(groupId, alice, 100, alice)).rejects.toMatchObject({ kind: "conflict", reason: "group_archived" });
    expect((await fetchGroupSummaries()).some(({ group }) => group.id === groupId)).toBe(false);
    expect((await fetchGroupSummaries({ includeArchived: true })).some(({ group }) => group.id === groupId)).toBe(true);
    await unarchiveGroup(groupId);
    await setGroupMemberRole(groupId, charlie, "admin");
    await as(charlie, () => removeGroupMember(groupId, alice));
    expect(await as(alice, () => fetchGroup(groupId))).toBeNull();
  });

  it("reads and updates only the signed-in user's profile", async () => {
    signIn(david);
    expect(await fetchMyProfile()).toMatchObject({ id: david, name: "David", avatarUrl: "https://example.test/a.png" });
    expect(await updateMyProfile({ name: " Dave ", avatarUrl: null })).toMatchObject({ id: david, name: "Dave", avatarUrl: null });
    await expect(updateMyProfile({ name: " ", avatarUrl: "javascript:alert(1)" })).rejects.toMatchObject({
      kind: "invalid_data", fields: { name: expect.any(String), avatarUrl: expect.any(String) },
    });
    await updateMyProfile({ name: "David" });
    await expect(as(null, fetchMyProfile)).rejects.toMatchObject({ kind: "authentication" });
  });

  it("pages through expenses, payments and activity without gaps or repeats, even at equal times", async () => {
    const groupId = await newGroup(bob);
    for (let index = 0; index < 7; index += 1) {
      await simpleExpense(groupId, alice, 100 + index, bob);
      await recordSettlement({ groupId, toUserId: bob, amountPaise: 1 + index, clientRequestId: randomUUID() });
    }
    await api.db.admin.query("UPDATE public.expenses SET created_at = '2026-01-01T00:00:00.123456Z' WHERE group_id = $1", [groupId]);
    const expenses = await allPages((cursor) => fetchExpensePage(groupId, { cursor, limit: 3 }));
    expect(expenses.map(({ id }) => id)).toEqual((await fetchGroupExpenses(groupId)).map(({ id }) => id));
    expect(expenses).toHaveLength(7);
    const payments = await allPages((cursor) => fetchPaymentPage(groupId, { cursor, limit: 2 }));
    expect(payments.map(({ amount_paise }) => amount_paise)).toEqual([7, 6, 5, 4, 3, 2, 1]);
    const events = await allPages<ActivityEvent>((cursor) => fetchActivity({ groupId, cursor, limit: 4 }));
    // Changing the dates above counted as seven edits.
    expect(new Set(events.map(({ id }) => id)).size).toBe(16 + 7);
    await expect(fetchExpensePage(groupId, { cursor: `2026-01-01",id.gt.0|${groupId}` })).rejects.toMatchObject({ kind: "invalid_data" });
    await expect(fetchExpensePage(groupId, { limit: 0 })).rejects.toMatchObject({ kind: "invalid_data" });
  });

  it("feeds the existing Home and group screens, also past the API's 1,000-row limit", async () => {
    const groupId = await newGroup(bob);
    await simpleExpense(groupId, alice, 500, bob);
    await api.db.admin.query(
      `WITH e AS (
         INSERT INTO public.expenses (group_id, description, amount_paise, paid_by, created_by, split_type)
         SELECT $1, 'Old', 200, $2, $2, 'equal' FROM generate_series(1, 1100) RETURNING id
       ), p AS (INSERT INTO public.expense_payers (expense_id, user_id, amount_paid_paise) SELECT id, $2, 200 FROM e)
       INSERT INTO public.expense_splits (expense_id, user_id, share_amount_paise) SELECT id, person, 100 FROM e, unnest(ARRAY[$2, $3]::uuid[]) person`,
      [groupId, alice, bob],
    );
    const detail = await fetchGroupDetail(groupId, alice);
    expect(detail.expenses).toHaveLength(1101);
    expect(detail.userBalancePaise).toBe(110_500);
    expect(await balancesOf(groupId)).toEqual({ [alice]: 110_500, [bob]: -110_500 });
    const dashboard = await fetchDashboard(alice);
    expect(dashboard.groups.find(({ group }) => group.id === groupId)?.balance).toBe(110_500);
    expect(dashboard.activities).toHaveLength(5);
    expect(dashboard.balance).toBe(dashboard.owed - dashboard.owe);
  });

  it("names people on Home and in the group, and prepares Settle Up", async () => {
    const groupId = await newGroup(bob, charlie);
    await simpleExpense(groupId, bob, 900, alice, bob, charlie);
    expect((await fetchDashboard(alice)).activities[0]).toMatchObject({ detail: "Paid by Bob", amount: -300 });

    expect((await fetchSettleUp(groupId, alice)).recipients).toEqual([
      { userId: bob, name: "Bob", owed: 300 }, { userId: charlie, name: "Charlie", owed: 0 },
    ]);
    const payment = await recordSettlement({ groupId, toUserId: bob, amountPaise: 300, clientRequestId: randomUUID() });
    expect((await fetchSettleUp(groupId, alice)).waiting.map(({ id }) => id)).toEqual([payment.id]);
    expect((await as(bob, () => fetchGroupSummaries())).find(({ group }) => group.id === groupId)?.paymentsToConfirm).toBe(1);
    await as(bob, () => confirmSettlement(payment.id));
    signIn(alice);
    expect(await fetchSettleUp(groupId, alice)).toMatchObject({ waiting: [], recipients: [{ owed: 0 }, { owed: 0 }] });

    // The names of people who have left stay readable.
    await as(alice, () => leaveGroup(groupId));
    signIn(bob);
    const detail = await fetchGroupDetail(groupId, bob);
    expect(detail.names.get(alice)).toBe("Alice");
    expect(detail.members.map(({ id }) => id)).toEqual([bob, charlie]);
    expect((await fetchDashboard(bob)).activities.map((activity) => activity.detail)).toContain("Alice paid you");
  });

  it("saves changed details to the same record after a lost answer", async () => {
    // The request reaches the database, but the app never hears back.
    const loseNextAnswer = (name: string): void => {
      const client = current.client as unknown as { rpc: (...args: unknown[]) => PromiseLike<unknown> };
      const rpc = client.rpc.bind(client);
      client.rpc = async (...args) => {
        const answer = await rpc(...args);
        if (args[0] !== name) return answer;
        client.rpc = rpc;
        return { data: null, error: { code: "", message: "TypeError: Network request failed" } };
      };
    };

    const submitGroup = createGroupSubmission(randomUUID());
    const countBefore = (await fetchGroupSummaries()).length;
    loseNextAnswer("create_group");
    await expect(submitGroup({ name: "Gao", type: "trip" })).rejects.toMatchObject({ kind: "network" });
    const { groupId } = await submitGroup({ name: "Goa", type: "trip" });
    expect(await fetchGroup(groupId)).toMatchObject({ name: "Goa" });
    expect(await fetchGroupSummaries()).toHaveLength(countBefore + 1);

    const submitExpense = createExpenseSubmission(groupId, randomUUID());
    const input = { description: "Taxi", amountPaise: 500, payers: [{ userId: alice, amount: 500 }], split: equally(alice), notes: "" };
    loseNextAnswer("create_expense_multi");
    await expect(submitExpense(input)).rejects.toMatchObject({ kind: "network" });
    await submitExpense({ ...input, amountPaise: 700, payers: [{ userId: alice, amount: 700 }] });
    expect((await fetchGroupExpenses(groupId)).map(({ core }) => core.totalAmount)).toEqual([700]);
  });
});
