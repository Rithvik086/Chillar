// Draws Chillar's artwork and writes it to assets/. Run from apps/mobile: node art/render.mjs [name...]
// Needs Google Chrome or Chromium (set CHROME to its path) and ImageMagick.
import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { scenes } from "./scenes.mjs";

const chrome = process.env.CHROME ?? "google-chrome";
const output =
  process.env.ART_OUT ??
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../assets");
const work = mkdtempSync(path.join(tmpdir(), "chillar-art-"));
mkdirSync(output, { recursive: true });
const run = promisify(execFile);
const wanted = process.argv.slice(2);
const queue = Object.entries(scenes).filter(
  ([name]) => wanted.length === 0 || wanted.includes(name),
);

async function render([name, draw]) {
  const [width, height, svg, kind] = draw();
  const id = name.replace(/\W/g, "-");
  const page = path.join(work, `${id}.html`);
  const png = path.join(work, `${id}.png`);
  const target = path.join(
    output,
    name.endsWith(".png") ? name : `${name}.webp`,
  );
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(
    page,
    `<!doctype html><style>body{margin:0;background:transparent}svg{display:block}</style>${svg}`,
  );
  // Chrome does not open windows narrower than about 500 pixels, so draw larger and crop.
  await run(chrome, [
    "--headless=new",
    "--hide-scrollbars",
    "--default-background-color=00000000",
    "--allow-file-access-from-files",
    `--user-data-dir=${path.join(work, `profile-${id}`)}`,
    `--window-size=${Math.max(width, 600)},${Math.max(height, 600)}`,
    `--screenshot=${png}`,
    `file://${page}`,
  ]);
  const crop = ["-crop", `${width}x${height}+0+0`, "+repage", "-strip"];
  const lossless = kind === "flat" || width <= 256;
  await run(
    "magick",
    target.endsWith(".png")
      ? [png, ...crop, target]
      : [
          png,
          ...crop,
          ...(lossless
            ? ["-define", "webp:lossless=true"]
            : ["-quality", "82"]),
          "-define",
          "webp:method=6",
          target,
        ],
  );
  console.log(name, `${width}x${height}`);
}

// A few browsers at a time: quick, without swamping the computer.
const worker = async () => {
  for (let next = queue.shift(); next; next = queue.shift()) await render(next);
};
try {
  await Promise.all([worker(), worker(), worker(), worker()]);
} finally {
  rmSync(work, { recursive: true, force: true });
}
