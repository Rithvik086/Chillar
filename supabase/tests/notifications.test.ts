import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { startTestDatabase, type TestDatabase } from "./harness";
import { actions, DENIED, refused } from "./helpers";

let db: TestDatabase;
let act: ReturnType<typeof actions>;
let asha: string;
let kabir: string;
let ravi: string;
let outsider: string;
let group: string;

const tokenOf = (name: string) => `ExponentPushToken[${name}]`;
const register = (as: string | null, token: string) =>
  db.as(as, "SELECT public.register_push_token($1)", [token]);
/** The messages sent since the last call, without the parts that are always the same. */
const sent = async () => {
  const { rows } = await db.admin.query(
    "WITH gone AS (DELETE FROM net.requests RETURNING *) SELECT * FROM gone ORDER BY id",
  );
  return rows.flatMap(({ body }) =>
    body.map(({ to, title, body: text }: Record<string, string>) => [
      to,
      title,
      text,
    ]),
  );
};

beforeAll(async () => {
  db = await startTestDatabase();
  act = actions(db);
  [asha, kabir, ravi, outsider] = await Promise.all(
    ["Asha", "Kabir", "Ravi", "Outsider"].map((full_name) =>
      db.createUser({ full_name }),
    ),
  );
}, 60_000);
afterAll(() => db?.stop());

beforeEach(async () => {
  await db.admin.query(
    "TRUNCATE public.push_tokens, public.push_requests, net.requests, net._http_response",
  );
  group = await db.createGroup(asha, [kabir, ravi]);
  await db.admin.query("UPDATE public.groups SET name = 'Goa' WHERE id = $1", [
    group,
  ]);
  for (const [person, name] of [
    [asha, "asha"],
    [kabir, "kabir"],
    [ravi, "ravi"],
    [outsider, "outsider"],
  ])
    await register(person, tokenOf(name));
  await sent();
});

describe("UPI IDs", () => {
  const get = async (as: string | null, of: string) =>
    (await db.as(as, "SELECT public.get_upi_id($1) AS id", [of]))[0].id;
  const set = (as: string | null, id: string | null) =>
    db.as(as, "SELECT public.set_upi_id($1)", [id]);

  it("are shown only to people who are in a group with them now", async () => {
    await set(kabir, " Kabir.S@OkAxis ");
    expect(await get(kabir, kabir)).toBe("kabir.s@okaxis");
    expect(await get(asha, kabir)).toBe("kabir.s@okaxis");
    expect(await get(outsider, kabir)).toBeNull();
    const other = await db.createUser();
    const small = await db.createGroup(other, [kabir]);
    expect(await get(other, kabir)).toBe("kabir.s@okaxis");
    await act.leave(kabir, small);
    expect(await get(other, kabir)).toBeNull();
    await expect(get(null, kabir)).rejects.toMatchObject(DENIED);
    await expect(
      db.as(asha, "SELECT upi_id FROM public.profiles"),
    ).rejects.toMatchObject(DENIED);
  });

  it("can be removed, and must look like one", async () => {
    await set(kabir, "9876543210@ybl");
    for (const id of ["kabir", "kabir@gmail.com", "a b@ybl", "@ybl", "k@&am=1"])
      await expect(set(kabir, id)).rejects.toMatchObject(refused("23514"));
    expect(await get(kabir, kabir)).toBe("9876543210@ybl");
    await set(kabir, " ");
    expect(await get(kabir, kabir)).toBeNull();
  });
});

describe("pushes about payments", () => {
  it("tell the other person at each step", async () => {
    const pay = () => act.pay(kabir, group, asha, 12_000_050);
    const first = await pay();
    expect(await sent()).toEqual([
      [
        tokenOf("asha"),
        "Kabir says they paid you ₹1,20,000.50",
        "Goa: did you get it? Open Chillar to answer.",
      ],
    ]);
    await act.resolve(asha, first.id, "confirmed");
    await act.resolve(asha, (await pay()).id, "rejected");
    await act.resolve(kabir, (await pay()).id, "cancelled");
    await act.receive(asha, group, kabir, 50_000);
    expect(
      (await sent())
        .map(([to, title]) => [to, title])
        .filter(([, title]) => !title.includes("says they paid")),
    ).toEqual([
      [tokenOf("kabir"), "Asha got your ₹1,20,000.50"],
      [tokenOf("kabir"), "Asha didn't get your ₹1,20,000.50"],
      [tokenOf("asha"), "Kabir cancelled their ₹1,20,000.50 payment"],
      [tokenOf("kabir"), "Asha recorded ₹500 from you"],
    ]);
  });

  it("are sent once when a payment is retried, and not when it fails", async () => {
    const requestId = randomUUID();
    await act.pay(kabir, group, asha, 100, requestId);
    await act.pay(kabir, group, asha, 100, requestId);
    await expect(act.pay(kabir, group, outsider, 100)).rejects.toThrow();
    expect(await sent()).toHaveLength(1);
  });

  it("never undo the payment when sending fails", async () => {
    await db.admin.query("ALTER TABLE net.requests RENAME TO broken");
    try {
      await act.receive(asha, group, kabir, 100);
    } finally {
      await db.admin.query("ALTER TABLE net.broken RENAME TO requests");
    }
    expect(await act.balances(asha, group)).toEqual({
      [kabir]: 100,
      [asha]: -100,
    });
  });
});

describe("pushes about expenses", () => {
  it("tell everyone involved except the person who did it what it means for them", async () => {
    const id = await act.createExpense(
      asha,
      group,
      { [asha]: 60_000, [ravi]: 30_000 },
      { [asha]: 30_000, [kabir]: 60_000 },
    );
    expect(await sent()).toEqual([
      [tokenOf("kabir"), "Asha added “Dinner”", "Goa: you borrowed ₹600"],
      [tokenOf("ravi"), "Asha added “Dinner”", "Goa: you lent ₹300"],
    ]);
    await act.updateExpense(asha, id, { [asha]: 100 }, { [kabir]: 100 });
    expect(await sent()).toEqual([
      [tokenOf("kabir"), "Asha changed “Dinner”", "Goa: you borrowed ₹1"],
    ]);
    await act.voidExpense(asha, id);
    expect(await sent()).toEqual([
      [tokenOf("kabir"), "Asha deleted “Dinner”", "Goa: it no longer counts."],
    ]);
  });

  it("do not reach people who have left", async () => {
    const id = await act.createExpense(
      asha,
      group,
      { [ravi]: 100, [asha]: 100 },
      { [ravi]: 100, [kabir]: 100 },
    );
    await act.leave(ravi, group);
    await sent();
    await act.voidExpense(asha, id);
    expect((await sent()).map(([to]) => to)).toEqual([tokenOf("kabir")]);
  });
});

describe("devices", () => {
  const tokens = async () =>
    (
      await db.admin.query(
        "SELECT token, user_id FROM public.push_tokens ORDER BY token",
      )
    ).rows;

  it("belong to whoever signed in last", async () => {
    await register(kabir, tokenOf("asha"));
    await db.as(asha, "SELECT public.unregister_push_token($1)", [
      tokenOf("asha"),
    ]);
    expect(await tokens()).toContainEqual({
      token: tokenOf("asha"),
      user_id: kabir,
    });
    await db.as(kabir, "SELECT public.unregister_push_token($1)", [
      tokenOf("asha"),
    ]);
    await act.pay(ravi, group, asha, 100);
    expect(await sent()).toEqual([]);
  });

  it("are limited to the five used last", async () => {
    for (let index = 1; index <= 7; index += 1)
      await register(outsider, tokenOf(`phone${index}`));
    expect(
      (await tokens())
        .filter(({ user_id }) => user_id === outsider)
        .map(({ token }) => token),
    ).toEqual([3, 4, 5, 6, 7].map((index) => tokenOf(`phone${index}`)));
  });

  it("are forgotten once Expo says the app is gone", async () => {
    await act.createExpense(
      asha,
      group,
      { [asha]: 200 },
      { [kabir]: 100, [ravi]: 100 },
    );
    await db.admin.query(
      `INSERT INTO net._http_response SELECT request_id, 200, $1 FROM public.push_requests`,
      [
        JSON.stringify({
          data: [
            { status: "ok", id: "1" },
            { status: "error", details: { error: "DeviceNotRegistered" } },
          ],
        }),
      ],
    );
    await act.pay(kabir, group, asha, 100);
    expect((await tokens()).map(({ token }) => token)).toEqual(
      ["asha", "kabir", "outsider"].map(tokenOf),
    );
    expect(await act.count("public.push_requests")).toBe(1);
  });

  it("survive answers that make no sense", async () => {
    for (const [status, content] of [
      [500, "<html>"],
      [200, '{"errors":[]}'],
      [200, "not json"],
    ]) {
      await act.pay(kabir, group, asha, 100);
      await db.admin.query(
        `INSERT INTO net._http_response SELECT request_id, $1, $2 FROM public.push_requests
         WHERE request_id NOT IN (SELECT id FROM net._http_response)`,
        [status, content],
      );
    }
    await act.pay(kabir, group, asha, 100);
    expect(await sent()).toHaveLength(4);
    expect(await tokens()).toHaveLength(4);
  });

  it("cannot be read, and need a real token and a signed-in user", async () => {
    for (const table of ["push_tokens", "push_requests"])
      await expect(
        db.as(asha, `SELECT * FROM public.${table}`),
      ).rejects.toMatchObject(DENIED);
    await expect(register(asha, "https://example.com")).rejects.toMatchObject(
      refused("23514"),
    );
    await expect(register(null, tokenOf("x"))).rejects.toMatchObject(DENIED);
  });
});
