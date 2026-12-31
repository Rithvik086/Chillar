import { randomUUID } from "node:crypto";
import type { Row, TestDatabase } from "./harness";

/** PostgreSQL error code plus the reason the app reads from DETAIL. */
export const refused = (code: string, detail?: string) =>
  detail ? { code, detail } : { code };
export const DENIED = refused("42501");

export type Amounts = Record<string, number>;
export const payers = (entries: Amounts) =>
  JSON.stringify(
    Object.entries(entries).map(([user_id, amount_paid_paise]) => ({
      user_id,
      amount_paid_paise,
    })),
  );
export const splits = (entries: Amounts, inputs?: Amounts) =>
  JSON.stringify(
    Object.entries(entries).map(([user_id, share_amount_paise]) => ({
      user_id,
      share_amount_paise,
      ...(inputs && { input_value: inputs[user_id] }),
    })),
  );

interface ExpenseOptions {
  splitType?: string;
  inputs?: Amounts;
  requestId?: string;
  description?: string;
}

/** Calls the real functions as a given user, with the arguments the app sends. */
export function actions(db: TestDatabase) {
  const one = async (
    as: string | null,
    sql: string,
    params: unknown[],
  ): Promise<Row> => (await db.as(as, sql, params))[0];
  return {
    async createExpense(
      as: string | null,
      groupId: string,
      paid: Amounts,
      owed: Amounts,
      options: ExpenseOptions = {},
    ): Promise<string> {
      const amount = Object.values(paid).reduce((sum, value) => sum + value, 0);
      return (
        await one(
          as,
          "SELECT public.create_expense_multi($1, $2, $3, $4::jsonb, $5, $6::jsonb, NULL, $7) AS id",
          [
            groupId,
            options.description ?? "Dinner",
            amount,
            payers(paid),
            options.splitType ?? "exact",
            splits(owed, options.inputs),
            options.requestId ?? null,
          ],
        )
      ).id;
    },
    async updateExpense(
      as: string | null,
      id: string,
      paid: Amounts,
      owed: Amounts,
      options: ExpenseOptions & { version?: string } = {},
    ): Promise<void> {
      const amount = Object.values(paid).reduce((sum, value) => sum + value, 0);
      await db.as(
        as,
        "SELECT public.update_expense_multi($1, $2, $3, $4::jsonb, $5, $6::jsonb, $7)",
        [
          id,
          options.description ?? "Dinner",
          amount,
          payers(paid),
          options.splitType ?? "exact",
          splits(owed, options.inputs),
          options.version ?? (await this.version(id)),
        ],
      );
    },
    // As text: a JavaScript Date would drop the microseconds.
    version: async (id: string): Promise<string> =>
      (
        await db.admin.query(
          "SELECT updated_at::text AS v FROM public.expenses WHERE id = $1",
          [id],
        )
      ).rows[0].v,
    voidExpense: (as: string | null, id: string) =>
      db.as(as, "SELECT public.void_expense($1)", [id]),
    pay: (
      as: string | null,
      groupId: string,
      to: string,
      amount: number,
      requestId: string = randomUUID(),
    ) =>
      one(as, "SELECT * FROM public.record_payment($1, $2, $3, $4)", [
        groupId,
        to,
        amount,
        requestId,
      ]),
    /** Records money that `as` received from someone. */
    receive: (
      as: string | null,
      groupId: string,
      from: string,
      amount: number,
      requestId: string = randomUUID(),
    ) =>
      one(as, "SELECT * FROM public.record_received_payment($1, $2, $3, $4)", [
        groupId,
        from,
        amount,
        requestId,
      ]),
    resolve: (as: string | null, paymentId: string, status: string) =>
      one(as, "SELECT * FROM public.resolve_payment($1, $2)", [
        paymentId,
        status,
      ]),
    invite: async (
      as: string | null,
      groupId: string,
      hours = 168,
      maxUses = 1,
    ): Promise<{ invite_id: string; token: string }> =>
      (await one(as, "SELECT * FROM public.create_group_invite($1, $2, $3)", [
        groupId,
        hours,
        maxUses,
      ])) as { invite_id: string; token: string },
    accept: async (as: string | null, token: string): Promise<string> =>
      (await one(as, "SELECT public.accept_group_invite($1) AS id", [token]))
        .id,
    leave: (as: string | null, groupId: string) =>
      db.as(as, "SELECT public.leave_group($1)", [groupId]),
    remove: (as: string | null, groupId: string, userId: string) =>
      db.as(as, "SELECT public.remove_group_member($1, $2)", [groupId, userId]),
    setRole: (
      as: string | null,
      groupId: string,
      userId: string,
      role: string,
    ) =>
      db.as(as, "SELECT public.set_group_member_role($1, $2, $3)", [
        groupId,
        userId,
        role,
      ]),
    archive: (as: string | null, groupId: string, archived = true) =>
      db.as(as, "SELECT public.set_group_archived($1, $2)", [
        groupId,
        archived,
      ]),
    /** Balances that are not zero, by user. */
    balances: async (as: string | null, groupId: string): Promise<Amounts> =>
      Object.fromEntries(
        (
          await db.as(as, "SELECT * FROM public.get_group_balances($1)", [
            groupId,
          ])
        )
          .filter(({ balance_paise }) => balance_paise !== 0)
          .map(({ user_id, balance_paise }) => [user_id, balance_paise]),
      ),
    events: async (groupId: string): Promise<string[]> =>
      (
        await db.admin.query(
          "SELECT event_type FROM public.activity_events WHERE group_id = $1 ORDER BY id",
          [groupId],
        )
      ).rows.map(({ event_type }) => event_type),
    count: async (from: string, params: unknown[] = []): Promise<number> =>
      (await db.admin.query(`SELECT count(*) AS n FROM ${from}`, params))
        .rows[0].n,
    member: async (groupId: string, userId: string): Promise<Row> =>
      (
        await db.admin.query(
          "SELECT role, status FROM public.group_members WHERE group_id = $1 AND user_id = $2",
          [groupId, userId],
        )
      ).rows[0],
  };
}
