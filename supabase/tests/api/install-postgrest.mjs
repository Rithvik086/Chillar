// Downloads the PostgREST server used by the API tests: the program Supabase runs in front of the
// database. Kept in node_modules/.cache, and only used if it matches the checksum below.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const VERSION = "v16.8";
const ASSETS = {
  "linux-x64": {
    file: `postgrest-${VERSION}-linux-static-x86-64.tar.xz`,
    sha256: "b71a3d14938c9539d04080d14ecfb21bf2ee010feb8f20261abd38eabcaf2fac",
  },
};

const root = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../..",
);
const directory = path.join(root, "node_modules/.cache/postgrest", VERSION);
const binary = path.join(directory, "postgrest");

if (!process.env.POSTGREST_BIN && !existsSync(binary)) {
  const asset = ASSETS[`${process.platform}-${process.arch}`];
  if (!asset) {
    console.error(
      `No PostgREST download is configured for ${process.platform}-${process.arch}. Install it and set POSTGREST_BIN to its path.`,
    );
    process.exit(1);
  }
  const response = await fetch(
    `https://github.com/PostgREST/postgrest/releases/download/${VERSION}/${asset.file}`,
    {
      signal: AbortSignal.timeout(60_000),
    },
  );
  if (!response.ok) throw new Error(`Download failed: ${response.status}`);
  const archive = Buffer.from(await response.arrayBuffer());
  const sha256 = createHash("sha256").update(archive).digest("hex");
  if (sha256 !== asset.sha256)
    throw new Error(`Unexpected checksum: ${sha256}`);
  mkdirSync(directory, { recursive: true });
  writeFileSync(path.join(directory, asset.file), archive);
  execFileSync("tar", ["-xJf", asset.file, "postgrest"], { cwd: directory });
}
