import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";

const supabaseDir = path.resolve(__dirname, "..");
const HARDENING_MIGRATION = "20261225120000_phase_a_hardening.sql";

// Counts and paise fit in a JS number in these tests; fail loudly if they ever do not.
pg.types.setTypeParser(20, (value) => {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed)) throw new RangeError(`unsafe bigint ${value}`);
  return parsed;
});

export type Row = Record<string, any>;

export interface TestDatabase {
  port: number;
  admin: pg.Client;
  /** Runs one statement in its own transaction as a signed-in user, or as anon when userId is null. */
  as: (userId: string | null, sql: string, params?: unknown[]) => Promise<Row[]>;
  createUser: (metadata?: Row, email?: string) => Promise<string>;
  createGroup: (adminId: string, memberIds?: string[]) => Promise<string>;
  stop: () => Promise<void>;
}

/**
 * Starts a throwaway PostgreSQL 17 server loaded with schema.sql plus every migration.
 * AUDIT_BASELINE=1 leaves out the Phase A migration, which shows the defects it repairs.
 */
export async function startTestDatabase(): Promise<TestDatabase> {
  hydrateBinaryLinks();
  const databaseDir = mkdtempSync(path.join(tmpdir(), "chillar-db-"));
  const port = await freePort();
  const server = new EmbeddedPostgres({
    databaseDir,
    port,
    user: "postgres",
    password: "postgres",
    persistent: false,
    // Durability is irrelevant for a throwaway database.
    postgresFlags: ["-c", "fsync=off", "-c", "listen_addresses=127.0.0.1"],
    onLog: () => {},
    onError: () => {},
  });
  await server.initialise();
  await server.start();

  const connection = { host: "127.0.0.1", port, user: "postgres", password: "postgres", database: "postgres" };
  const pool = new pg.Pool({ ...connection, max: 10 });
  const admin = new pg.Client(connection);

  const stop = async (): Promise<void> => {
    await admin.end().catch(() => {});
    await pool.end().catch(() => {});
    await server.stop();
    rmSync(databaseDir, { recursive: true, force: true });
  };

  const as: TestDatabase["as"] = async (userId, sql, params = []) => {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT set_config('request.jwt.claim.sub', $1, true)", [userId ?? ""]);
      await client.query(`SET LOCAL ROLE ${userId === null ? "anon" : "authenticated"}`);
      const { rows } = await client.query(sql, params);
      await client.query("COMMIT");
      return rows;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  };

  const createUser: TestDatabase["createUser"] = async (metadata = { full_name: "Test User" }, email = "user@example.test") => {
    const { rows } = await pool.query(
      "INSERT INTO auth.users (email, raw_user_meta_data) VALUES ($1, $2) RETURNING id",
      [email, metadata],
    );
    return rows[0].id;
  };

  const createGroup: TestDatabase["createGroup"] = async (adminId, memberIds = []) => {
    const [{ id }] = await as(adminId, "SELECT public.create_group('Test group') AS id");
    for (const memberId of memberIds) {
      await admin.query("INSERT INTO public.group_members (group_id, user_id) VALUES ($1, $2)", [id, memberId]);
    }
    return id;
  };

  try {
    await admin.connect();
    await admin.query(readFileSync(path.join(__dirname, "bootstrap.sql"), "utf8"));
    await admin.query(readFileSync(path.join(supabaseDir, "schema.sql"), "utf8"));
    // schema.sql only dumps the public schema, so this trigger is not recorded anywhere in the repo.
    await admin.query(
      "CREATE TRIGGER on_auth_user_created_chillar AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user()",
    );
    const migrationsDir = path.join(supabaseDir, "migrations");
    for (const file of readdirSync(migrationsDir).filter((name) => name.endsWith(".sql")).sort()) {
      if (process.env.AUDIT_BASELINE === "1" && file === HARDENING_MIGRATION) continue;
      await admin.query(readFileSync(path.join(migrationsDir, file), "utf8"));
    }
    // The dump sets session options such as row_security; start tests from a clean session.
    await admin.query("RESET ALL");
  } catch (error) {
    await stop();
    throw error;
  }

  return { port, admin, as, createUser, createGroup, stop };
}

/** npm may skip the binary package's install script, which only recreates library symlinks. */
function hydrateBinaryLinks(): void {
  const require = createRequire(__filename);
  const embeddedRequire = createRequire(require.resolve("embedded-postgres"));
  const platform = process.platform === "win32" ? "windows" : process.platform;
  let entry: string;
  try {
    entry = embeddedRequire.resolve(`@embedded-postgres/${platform}-${process.arch}`);
  } catch {
    return; // Let embedded-postgres report an unsupported platform itself.
  }
  let root = path.dirname(entry);
  while (!existsSync(path.join(root, "package.json"))) root = path.dirname(root);
  const script = path.join(root, "scripts", "hydrate-symlinks.js");
  if (existsSync(script)) execFileSync(process.execPath, [script], { cwd: root, stdio: "ignore" });
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address() as { port: number };
      probe.close(() => resolve(port));
    });
  });
}
