import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { startTestDatabase, type TestDatabase } from "./harness";
import { actions, DENIED } from "./helpers";

let db: TestDatabase;
let act: ReturnType<typeof actions>;
let admin: string;
let asha: string;
let ravi: string;
let outsider: string;
let group: string;
let expense: string;

const add = (as: string | null, path: string) =>
  db.as(
    as,
    "INSERT INTO storage.objects (bucket_id, name) VALUES ('bills', $1)",
    [path],
  );
const list = async (as: string, groupId = group): Promise<string[]> =>
  (
    await db.as(
      as,
      "SELECT name FROM storage.objects WHERE name LIKE $1 ORDER BY name",
      [`${groupId}/%`],
    )
  ).map(({ name }) => name);
const settled = async (as: string): Promise<string[]> =>
  (
    await db.as(as, "SELECT * FROM public.get_settled_bills($1) AS name", [
      group,
    ])
  ).map(({ name }) => name);
const remove = async (as: string, path: string): Promise<number> =>
  (
    await db.as(
      as,
      "DELETE FROM storage.objects WHERE name = $1 RETURNING name",
      [path],
    )
  ).length;
const path = (slot: number | string, id = expense, groupId = group) =>
  `${groupId}/${id}/${slot}.jpg`;

beforeAll(async () => {
  db = await startTestDatabase();
  act = actions(db);
  [admin, asha, ravi, outsider] = await Promise.all(
    [1, 2, 3, 4].map(() => db.createUser()),
  );
}, 60_000);
afterAll(() => db?.stop());
beforeEach(async () => {
  group = await db.createGroup(admin, [asha, ravi]);
  expense = await act.createExpense(
    asha,
    group,
    { [asha]: 1000 },
    { [ravi]: 1000 },
  );
});

describe("bill photos", () => {
  it("live in a private bucket that takes only small JPEG files", async () => {
    const { rows } = await db.admin.query(
      "SELECT public, file_size_limit, allowed_mime_types FROM storage.buckets WHERE id = 'bills'",
    );
    expect(rows).toEqual([
      {
        public: false,
        file_size_limit: 5242880,
        allowed_mime_types: ["image/jpeg"],
      },
    ]);
  });

  it("are added by whoever can edit the expense, and seen by the group only", async () => {
    await add(asha, path(1));
    await add(admin, path(2));
    await expect(add(ravi, path(3))).rejects.toMatchObject(DENIED);
    await expect(add(outsider, path(3))).rejects.toMatchObject(DENIED);
    await expect(add(null, path(3))).rejects.toMatchObject(DENIED);
    expect(await list(ravi)).toEqual([path(1), path(2)]);
    expect(await list(outsider)).toEqual([]);
    await act.leave(admin, group);
    expect(await list(admin)).toEqual([]);
  });

  it("number three per expense at most, under that expense's own group", async () => {
    for (const slot of [1, 2, 3]) await add(asha, path(slot));
    await expect(add(asha, path(1))).rejects.toMatchObject({ code: "23505" });
    const otherGroup = await db.createGroup(asha);
    for (const bad of [
      path(4),
      path(0),
      path("x"),
      path(1).toUpperCase(),
      `${path(1)}/2.jpg`,
      path(1, expense, otherGroup),
      path(1, "nonsense"),
    ]) {
      await expect(add(asha, bad)).rejects.toMatchObject(DENIED);
    }
  });

  it("cannot be added to a voided expense", async () => {
    await act.voidExpense(asha, expense);
    await expect(add(asha, path(1))).rejects.toMatchObject(DENIED);
  });

  it("can be removed early by whoever can edit the expense, but not by others", async () => {
    await add(asha, path(1));
    expect(await remove(ravi, path(1))).toBe(0);
    expect(await remove(outsider, path(1))).toBe(0);
    expect(await remove(asha, path(1))).toBe(1);
  });

  it("can be deleted by any member once the last payment is confirmed, and not before", async () => {
    await add(asha, path(1));
    expect(await settled(ravi)).toEqual([]);
    const { id } = await act.pay(ravi, group, asha, 1000);
    expect(await settled(ravi)).toEqual([]);
    await act.resolve(asha, id, "confirmed");
    expect(await settled(ravi)).toEqual([path(1)]);
    expect(await settled(outsider)).toEqual([]);
    expect(await remove(outsider, path(1))).toBe(0);
    expect(await remove(ravi, path(1))).toBe(1);
  });

  it("are kept while only part is paid or another payment waits for an answer", async () => {
    await add(asha, path(1));
    await act.resolve(
      asha,
      (await act.pay(ravi, group, asha, 400)).id,
      "confirmed",
    );
    expect(await settled(admin)).toEqual([]);
    const advance = await act.pay(admin, group, ravi, 50);
    await act.resolve(
      asha,
      (await act.pay(ravi, group, asha, 600)).id,
      "confirmed",
    );
    expect(await settled(admin)).toEqual([]);
    await act.resolve(admin, advance.id, "cancelled");
    expect(await settled(admin)).toEqual([path(1)]);
  });

  it("are not deleted at once when their own expense uses up an advance", async () => {
    await act.voidExpense(asha, expense);
    await act.resolve(
      asha,
      (await act.pay(ravi, group, asha, 500)).id,
      "confirmed",
    );
    const dinner = await act.createExpense(
      asha,
      group,
      { [asha]: 500 },
      { [ravi]: 500 },
    );
    await add(asha, path(1, dinner));
    expect(await act.balances(asha, group)).toEqual({});
    expect(await settled(ravi)).toEqual([]);
    await act.createExpense(asha, group, { [asha]: 10 }, { [asha]: 10 });
    expect(await settled(ravi)).toEqual([path(1, dinner)]);
  });

  it("of a voided expense go once the group is settled", async () => {
    await add(asha, path(1));
    await act.voidExpense(asha, expense);
    expect(await settled(ravi)).toEqual([path(1)]);
  });
});

describe("paying in advance", () => {
  it("is taken off what the sender owes later", async () => {
    await act.voidExpense(asha, expense);
    await act.resolve(
      ravi,
      (await act.pay(asha, group, ravi, 500)).id,
      "confirmed",
    );
    expect(await act.balances(asha, group)).toEqual({
      [asha]: 500,
      [ravi]: -500,
    });
    await act.createExpense(ravi, group, { [ravi]: 300 }, { [asha]: 300 });
    expect(await act.balances(asha, group)).toEqual({
      [asha]: 200,
      [ravi]: -200,
    });
  });
});
