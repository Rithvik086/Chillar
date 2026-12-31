import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { startTestDatabase } from "./harness";

const OUTPUT = path.resolve(
  __dirname,
  "../../apps/mobile/src/types/database.types.ts",
);

// The API version of the live project, which a plain database cannot report.
const API_VERSION = `export type Database = {
  __InternalSupabase: { PostgrestVersion: "14.18" }`;

/** Writes the app's database types from the migrations, without contacting the live project. */
async function main(): Promise<void> {
  const db = await startTestDatabase();
  try {
    const url = `postgresql://postgres:postgres@127.0.0.1:${db.port}/postgres?sslmode=disable`;
    const types = execFileSync(
      "npx",
      ["supabase", "gen", "types", `--remote=${url}`, "--schema", "public"],
      {
        encoding: "utf8",
        timeout: 60_000,
        stdio: ["ignore", "pipe", "inherit"],
      },
    );
    if (!types.includes("export type Database"))
      throw new Error(`Unexpected output: ${types.slice(0, 500)}`);
    const source = types.replace(/export type Database = \{/, API_VERSION);
    // The CLI output is unformatted; printing it with the compiler keeps diffs readable.
    const file = ts.createSourceFile(
      "types.ts",
      source,
      ts.ScriptTarget.Latest,
    );
    writeFileSync(OUTPUT, ts.createPrinter().printFile(file));
  } finally {
    await db.stop();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
