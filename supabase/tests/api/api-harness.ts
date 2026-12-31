import { spawn } from "node:child_process";
import { createHmac } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database.types";
import { freePort, startTestDatabase, type TestDatabase } from "../harness";

export const POSTGREST_BIN =
  process.env.POSTGREST_BIN ??
  path.resolve(
    __dirname,
    "../../../node_modules/.cache/postgrest/v16.8/postgrest",
  );
export const hasPostgrest = existsSync(POSTGREST_BIN);

const JWT_SECRET = "a-secret-that-only-this-test-server-uses";
const API_KEY = "test-key";

export interface TestApi {
  db: TestDatabase;
  /** A Supabase client signed in as this user, or signed out when the ID is null. */
  clientFor: (userId: string | null) => SupabaseClient<Database>;
  stop: () => Promise<void>;
}

/** The test database behind a real PostgREST server, configured like a Supabase project. */
export async function startTestApi(): Promise<TestApi> {
  const db = await startTestDatabase();
  await db.admin.query(
    "CREATE ROLE authenticator LOGIN NOINHERIT PASSWORD 'authenticator'; GRANT anon, authenticated TO authenticator",
  );
  const port = await freePort();
  const server = spawn(POSTGREST_BIN, [], {
    stdio: "ignore",
    env: {
      ...process.env,
      PGRST_DB_URI: `postgres://authenticator:authenticator@127.0.0.1:${db.port}/postgres`,
      PGRST_DB_SCHEMAS: "public",
      PGRST_DB_ANON_ROLE: "anon",
      PGRST_DB_MAX_ROWS: "1000",
      PGRST_JWT_SECRET: JWT_SECRET,
      PGRST_SERVER_HOST: "127.0.0.1",
      PGRST_SERVER_PORT: String(port),
    },
  });
  const url = `http://127.0.0.1:${port}`;
  const stop = async (): Promise<void> => {
    server.kill();
    await db.stop();
  };
  try {
    await waitUntilReady(url);
  } catch (error) {
    await stop();
    throw error;
  }

  const clientFor: TestApi["clientFor"] = (userId) => {
    const token =
      userId === null
        ? null
        : signToken({
            sub: userId,
            role: "authenticated",
            exp: Math.floor(Date.now() / 1000) + 600,
          });
    const client = createClient<Database>(url, API_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        // Supabase serves PostgREST under /rest/v1 and accepts requests without a session token.
        fetch: (input, init) => {
          const headers = new Headers(init?.headers);
          if (token) headers.set("Authorization", `Bearer ${token}`);
          else headers.delete("Authorization");
          return fetch(String(input).replace("/rest/v1", ""), {
            ...init,
            headers,
          });
        },
      },
    });
    // The services read only the user's ID from the session.
    client.auth.getSession = async () =>
      ({
        data: { session: userId === null ? null : { user: { id: userId } } },
        error: null,
      }) as Awaited<ReturnType<typeof client.auth.getSession>>;
    return client;
  };

  return { db, clientFor, stop };
}

function signToken(payload: object): string {
  const encode = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString("base64url");
  const content = `${encode({ alg: "HS256", typ: "JWT" })}.${encode(payload)}`;
  return `${content}.${createHmac("sha256", JWT_SECRET).update(content).digest("base64url")}`;
}

async function waitUntilReady(url: string): Promise<void> {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    // Answers 503 until it has read the database schema.
    const status = await fetch(url).then(
      (response) => response.status,
      () => 0,
    );
    if (status > 0 && status < 500) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error("PostgREST did not start");
}
