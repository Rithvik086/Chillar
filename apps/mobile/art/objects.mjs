// The objects Chillar's pictures are made of. Each returns SVG drawn at the given place.
import {
  BRASS,
  CHAI,
  CREAM,
  INK,
  PAPER,
  VERMILION,
  beads,
  circle,
  clipped,
  ellipse,
  fill,
  guilloche,
  hatch,
  line,
  polar,
  printed,
  rad,
  rings,
  sector,
  swell,
} from "./engrave.mjs";

/** An invented rupee sign, built from the same heavy strokes as the wordmark. */
function rupee(cx, cy, s) {
  const p = (x, y) => `${(cx + x * s).toFixed(1)} ${(cy + y * s).toFixed(1)}`;
  return `M${p(-92, -140)}L${p(100, -140)}L${p(86, -100)}L${p(44, -100)}Q${p(60, -84)} ${p(65, -64)}L${p(100, -64)}L${p(86, -24)}L${p(64, -24)}Q${p(48, 34)} ${p(-22, 42)}L${p(82, 146)}L${p(20, 146)}L${p(-92, 32)}L${p(-92, 4)}L${p(-50, 4)}Q${p(2, 4)} ${p(16, -24)}L${p(-92, -24)}L${p(-78, -64)}L${p(18, -64)}Q${p(4, -100)} ${p(-46, -100)}L${p(-106, -100)}Z`;
}

/** The face of the large coin, to be cut into pieces. */
function coinFace(cx, cy, r) {
  const k = r / 430;
  // Light falls from the upper left.
  const shade = (degrees) => 0.5 + 0.5 * Math.cos(rad(degrees - 48));
  const field = r - 158 * k;
  return (
    fill(circle(cx, cy, r), BRASS) +
    rings(cx, cy, r - 26 * k, r - 8 * k, {
      gap: 9 * k,
      tone: (d) => shade(d) * 0.9,
    }) +
    line(circle(cx, cy, r - 36 * k), 6 * k) +
    beads(cx, cy, r - 58 * k, 84, 8.4 * k) +
    line(circle(cx, cy, r - 80 * k), 4 * k) +
    guilloche(cx, cy, r - 114 * k, 24 * k, 36, 2, 5 * k) +
    guilloche(cx, cy, r - 114 * k, 10 * k, 36, 2, 3 * k) +
    line(circle(cx, cy, r - 148 * k), 7 * k) +
    rings(cx, cy, 6, field - 4 * k, {
      gap: 12.5 * k,
      tone: (d, radius) => 0.12 + shade(d) * 0.62 * (radius / field) ** 1.3,
    }) +
    fill(rupee(cx + 13 * k, cy + 13 * k, 1.24 * k), INK) +
    fill(rupee(cx, cy, 1.24 * k), PAPER) +
    clipped(
      rupee(cx, cy, 1.24 * k),
      hatch([cx - 140 * k, cy - 190 * k, 280 * k, 380 * k], {
        angle: 0,
        gap: 11 * k,
        tone: (x, y) => 0.1 + 0.55 * ((x - cx + y - cy) / (300 * k)),
      }),
    ) +
    line(rupee(cx, cy, 1.24 * k), 8 * k)
  );
}

/** One piece of the coin, with its thickness towards the lower right. */
export function coinPiece(
  cx,
  cy,
  r,
  from,
  to,
  [dx, dy] = [0, 0],
  depth = [30, 46],
) {
  const [x, y] = [cx + dx, cy + dy];
  const shape = sector(x, y, r, from, to);
  const steps = 24;
  const layers = Array.from({ length: steps + 1 }, (_, i) => [
    (depth[0] * i) / steps,
    (depth[1] * i) / steps,
  ]);
  const stacked = (body) =>
    layers
      .map(([ox, oy]) => `<g transform="translate(${ox} ${oy})">${body}</g>`)
      .join("");
  const across = ([px, py]) =>
    `M${px.toFixed(1)} ${py.toFixed(1)}l${depth[0]} ${depth[1]}`;
  const reeds = Array.from({ length: Math.floor((to - from) / 2.4) }, (_, i) =>
    across(polar(x, y, r, from + i * 2.4)),
  ).join("");
  const cuts = [from, to]
    .map((edge) =>
      Array.from({ length: 34 }, (_, i) =>
        across(polar(x, y, (r * (i + 0.5)) / 34, edge)),
      ).join(""),
    )
    .join("");
  return (
    `<g stroke="${INK}" stroke-width="17" stroke-linejoin="round">${stacked(fill(shape, INK))}</g>` +
    stacked(fill(shape, BRASS)) +
    line(reeds, 4.5) +
    line(cuts, 5) +
    clipped(
      shape,
      `<g transform="translate(${dx} ${dy})">${coinFace(cx, cy, r)}</g>`,
    ) +
    line(shape, 9)
  );
}

/** A short pile of coins seen from slightly above. */
export function coinStack(
  cx,
  base,
  rx,
  count,
  { ry = rx * 0.34, height = rx * 0.27, seed = 1 } = {},
) {
  let out = "";
  for (let i = 0; i < count; i += 1) {
    const x = cx + Math.sin(i * 2.4 + seed) * rx * 0.07;
    const y = base - i * height;
    const side = `M${x - rx} ${y - height}v${height}a${rx} ${ry} 0 0 0 ${rx * 2} 0v${-height}Z`;
    let reeds = "";
    for (let a = 4; a < 180; a += 6.5) {
      const [px, py] = [x - Math.cos(rad(a)) * rx, y + Math.sin(rad(a)) * ry];
      const heavy = a > 100 ? 5.4 : 2.6;
      reeds += line(`M${px} ${py - 5}v${-height + 10}`, heavy);
    }
    out += printed(fill(side, BRASS), clipped(side, reeds) + line(side, 7));
    const top = ellipse(x, y - height, rx, ry);
    out += printed(fill(top, BRASS), line(top, 7));
    if (i === count - 1) {
      out += line(ellipse(x, y - height, rx * 0.8, ry * 0.8), 4);
      out += clipped(
        ellipse(x, y - height, rx * 0.78, ry * 0.78),
        hatch([x - rx, y - height - ry, rx * 2, ry * 2], {
          angle: 0,
          gap: 9,
          tone: (px) => 0.15 + 0.55 * ((px - x + rx) / (rx * 2)),
        }),
      );
    }
  }
  return out;
}

/** A cutting-chai glass: half a cup, made to be shared. */
export function chaiGlass(cx, base, h, { level = 0.3 } = {}) {
  const top = h * 0.36;
  const bottom = h * 0.25;
  const ry = top * 0.27;
  const y0 = base - h;
  const at = (t) => top + (bottom - top) * t;
  const wall = (t0, t1) => {
    const [a, b] = [at(t0), at(t1)];
    return `M${cx - a} ${y0 + h * t0}L${cx - b} ${y0 + h * t1}A${b} ${(ry * b) / top} 0 0 0 ${cx + b} ${y0 + h * t1}L${cx + a} ${y0 + h * t0}`;
  };
  const body = `${wall(0, 1)}A${top} ${ry} 0 0 0 ${cx - top} ${y0}Z`;
  const tea = `${wall(level, 0.9)}A${at(level)} ${(ry * at(level)) / top} 0 0 1 ${cx - at(level)} ${y0 + h * level}Z`;
  const surface = ellipse(
    cx,
    y0 + h * level,
    at(level),
    (ry * at(level)) / top,
  );
  const facets = [-0.62, -0.24, 0.2, 0.58]
    .map(
      (f) =>
        `M${cx + at(0.4) * f} ${y0 + h * 0.44}L${cx + at(0.93) * f} ${y0 + h * 0.97}`,
    )
    .join("");
  return printed(
    fill(body, PAPER) + fill(tea, CHAI) + fill(surface, BRASS),
    clipped(
      tea,
      hatch([cx - top, y0, top * 2, h * 1.1], {
        angle: 90,
        gap: h * 0.036,
        tone: (x) => 0.04 + 0.85 * ((x - cx + top * 0.35) / (top * 1.2)),
      }),
    ) +
      line(facets, h * 0.02) +
      line(
        `M${cx - at(0.5) * 0.8} ${y0 + h * 0.46}L${cx - at(0.86) * 0.8} ${y0 + h * 0.84}`,
        h * 0.045,
        CREAM,
      ) +
      line(surface, h * 0.018) +
      line(ellipse(cx, y0, top, ry), h * 0.026) +
      line(body, h * 0.032),
  );
}

/** Steam, drawn as the curling ribbon of an old label. */
export const steam = (cx, base, h) =>
  [-0.13, 0.13]
    .map((shift, i) => {
      const points = Array.from({ length: 40 }, (_, j) => {
        const t = j / 39;
        return [
          cx + shift * h + Math.sin(t * 6.6 + i * 1.1) * h * 0.075 * (0.5 + t),
          base - t * h * (i ? 0.82 : 1),
        ];
      });
      const width = ([, y]) =>
        h *
          0.075 *
          Math.sin(
            Math.PI *
              Math.min(1, Math.max(0, (base - y) / (h * (i ? 0.82 : 1)))),
          ) +
        2;
      return (
        swell(points, (p) => width(p) + 10, INK) + swell(points, width, PAPER)
      );
    })
    .join("");

/** A bahi-khata: the long cloth-bound account book, quilted and tied with cord. */
export function ledger(x, y, w, h, angle, cloth = VERMILION) {
  const thick = h * 0.2;
  const skew = w * 0.1;
  const cover = `M${x + skew} ${y}L${x + w + skew} ${y}Q${x + w + skew + 14} ${y + h * 0.5} ${x + w} ${y + h}L${x} ${y + h}Q${x + 12} ${y + h * 0.5} ${x + skew} ${y}Z`;
  const pages = `M${x + 8} ${y + h}L${x + w - 4} ${y + h}L${x + w + skew - 4} ${y + 24}L${x + w + skew + 2} ${y + thick}L${x + w + 4} ${y + h + thick}L${x + 14} ${y + h + thick}Z`;
  const back = `M${x} ${y + h + thick}L${x + w + 4} ${y + h + thick}L${x + w + skew + 8} ${y + thick}l0 22L${x + w + 6} ${y + h + thick + 24}L${x} ${y + h + thick + 24}Z`;
  const quilt = [];
  for (let row = 0.14; row < 0.95; row += 0.145) {
    for (let col = 0.04; col < 0.97; col += 0.052) {
      const sx =
        x +
        skew * (1 - row) +
        w * (col + (Math.round(row * 100) % 2 ? 0.026 : 0));
      const sy = y + h * row;
      quilt.push(`M${sx} ${sy}l${w * 0.021} ${-h * 0.045}`);
    }
  }
  const leaves = [0.2, 0.4, 0.6, 0.8]
    .map(
      (t) =>
        `M${x + 10} ${y + h + thick * t}L${x + w} ${y + h + thick * t}L${x + w + skew - 2} ${y + 22 + thick * t}`,
    )
    .join("");
  const cordAt = (t) => {
    const [ax, bx] = [x + skew + w * t, x + w * t];
    return `M${ax} ${y}L${bx} ${y + h}L${bx + 3} ${y + h + thick}`;
  };
  const cords = cordAt(0.66) + cordAt(0.71);
  const [kx, ky] = [x + skew * 0.5 + w * 0.685, y + h * 0.52];
  const knot = `M${kx} ${ky}c-40 -64 -106 -46 -92 -10c10 26 58 24 92 10c36 -70 104 -52 92 -14c-10 26 -58 26 -92 14c-14 36 -32 66 -62 92M${kx} ${ky}c20 34 30 62 58 84`;
  return `<g transform="rotate(${angle} ${x + w / 2} ${y + h / 2})">${printed(
    fill(back, cloth) + fill(pages, CREAM) + fill(cover, cloth),
    line(back, 7) +
      line(leaves, 3.4) +
      line(pages, 7) +
      clipped(
        cover,
        hatch([x, y, w + skew + 20, h], {
          angle: 28,
          gap: 13,
          tone: (px, py) => 0.95 * ((px - x) / w + (py - y) / h - 1.02),
        }),
      ) +
      line(quilt.join(""), 6, PAPER) +
      line(cover, 9) +
      line(cords, 19) +
      line(cords, 9, PAPER) +
      line(knot, 23) +
      line(knot, 11, PAPER),
  )}</g>`;
}

/** A paper slip coming off its roll. Its lines are marks, not words. */
export function receipt(x, y, w, h, angle, rows = 6) {
  const teeth = 9;
  const foot = Array.from(
    { length: teeth * 2 },
    (_, i) =>
      `L${x + w - ((i + 1) * w) / (teeth * 2)} ${y + h + (i % 2 ? 0 : 20)}`,
  ).join("");
  const slip = `M${x} ${y}L${x + w} ${y}C${x + w - 26} ${y + h * 0.3} ${x + w + 22} ${y + h * 0.62} ${x + w} ${y + h}${foot}C${x + 22} ${y + h * 0.62} ${x - 26} ${y + h * 0.3} ${x} ${y}Z`;
  const r = w * 0.13;
  const roll = `M${x - 6} ${y - r}A${r * 0.55} ${r} 0 0 0 ${x - 6} ${y + r}L${x + w + 10} ${y + r}A${r * 0.55} ${r} 0 0 0 ${x + w + 10} ${y - r}Z`;
  const end = ellipse(x + w + 10, y, r * 0.55, r);
  const sway = (t) => -12 * Math.sin(t * Math.PI * 2);
  let marks = "";
  for (let i = 0; i < rows; i += 1) {
    const t = 0.18 + (i * 0.5) / rows;
    marks += `M${x + sway(t) + w * 0.13} ${y + h * t}h${w * [0.42, 0.3, 0.48, 0.36, 0.26, 0.44][i % 6]}M${x + sway(t) + w * 0.72} ${y + h * t}h${w * 0.15}`;
  }
  return `<g transform="rotate(${angle} ${x + w / 2} ${y + h / 2})">${printed(
    fill(slip, CREAM) + fill(roll, PAPER) + fill(end, CREAM),
    clipped(
      slip,
      hatch([x - 20, y, w + 40, h + 24], {
        angle: 90,
        gap: 12,
        tone: (px, py) =>
          Math.max((px - x) / w - 0.78, 0) * 2.6 +
          0.9 * (1 - (py - y - r) / (h * 0.09)),
      }),
    ) +
      line(marks, 9) +
      line(`M${x + w * 0.1 + sway(0.7)} ${y + h * 0.7}h${w * 0.8}`, 5) +
      line(
        `M${x + w * 0.12 + sway(0.78)} ${y + h * 0.78}h${w * 0.32}M${x + w * 0.6 + sway(0.78)} ${y + h * 0.78}h${w * 0.27}`,
        17,
        VERMILION,
      ) +
      line(slip, 8) +
      fill(roll, PAPER) +
      clipped(
        roll,
        hatch([x - 20, y - r, w + 60, r * 2], {
          angle: 0,
          gap: 9,
          tone: (_px, py) => 0.12 + 0.8 * ((py - y) / r),
        }),
      ) +
      line(roll, 8) +
      fill(end, CREAM) +
      line(end, 7) +
      line(ellipse(x + w + 10, y, r * 0.24, r * 0.48), 5),
  )}</g>`;
}
