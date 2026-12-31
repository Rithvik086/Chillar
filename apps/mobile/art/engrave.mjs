// A small engraving press: turns shapes and tones into SVG that looks cut, inked and printed.
// Shading is never a gradient. It is made of lines and dots whose thickness follows the tone.

export const INK = "#24231F";
export const FOREST = "#244B35";
export const LEAF = "#35664A";
export const VERMILION = "#BC4935";
export const BRASS = "#E5B849";
export const PAPER = "#F5EBD7";
export const CREAM = "#FFFDF8";
/** Vermilion printed over brass, as a press with few inks would make a brown. */
export const CHAI = "#C9793A";

const n = (value) => Number(value.toFixed(1));
const clamp01 = (value) => Math.max(0, Math.min(1, value));
export const rad = (degrees) => (degrees * Math.PI) / 180;
export const polar = (cx, cy, r, degrees) => [
  cx + r * Math.cos(rad(degrees)),
  cy + r * Math.sin(rad(degrees)),
];

let clipCount = 0;
/** Draws `content` only inside `path`. */
export function clipped(path, content) {
  const id = `clip${(clipCount += 1)}`;
  return `<clipPath id="${id}"><path d="${path}"/></clipPath><g clip-path="url(#${id})">${content}</g>`;
}

export const fill = (path, color) => `<path d="${path}" fill="${color}"/>`;
export const line = (path, width = 8, color = INK) =>
  `<path d="${path}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"/>`;

/** One object: colour first, printed slightly out of register, then its ink. */
export const printed = (colour, ink, [dx, dy] = [4, 3]) =>
  `<g transform="translate(${dx} ${dy})">${colour}</g>${ink}`;

export const polygon = (points) =>
  `M${points.map(([x, y]) => `${n(x)} ${n(y)}`).join("L")}Z`;
export const polyline = (points) =>
  `M${points.map(([x, y]) => `${n(x)} ${n(y)}`).join("L")}`;
export const circle = (cx, cy, r) => ellipse(cx, cy, r, r);
export const ellipse = (cx, cy, rx, ry) =>
  `M${n(cx - rx)} ${n(cy)}a${n(rx)} ${n(ry)} 0 1 0 ${n(rx * 2)} 0a${n(rx)} ${n(ry)} 0 1 0 ${n(-rx * 2)} 0Z`;
export const roundRect = (x, y, w, h, r) =>
  `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}Z`;

/** Part of a ring or disc, from one angle to another. */
export function sector(cx, cy, r, from, to, inner = 0) {
  const large = to - from > 180 ? 1 : 0;
  const [ax, ay] = polar(cx, cy, r, from);
  const [bx, by] = polar(cx, cy, r, to);
  const outer = `M${n(ax)} ${n(ay)}A${r} ${r} 0 ${large} 1 ${n(bx)} ${n(by)}`;
  if (inner === 0) return `${outer}L${n(cx)} ${n(cy)}Z`;
  const [dx, dy] = polar(cx, cy, inner, to);
  const [ex, ey] = polar(cx, cy, inner, from);
  return `${outer}L${n(dx)} ${n(dy)}A${inner} ${inner} 0 ${large} 0 ${n(ex)} ${n(ey)}Z`;
}

/** A line whose width changes along its length. Splits where it fades out. */
export function swell(points, widthAt, color = INK, thinnest = 0.9) {
  let path = "";
  let run = [];
  const flush = () => {
    if (run.length > 1) {
      const left = [];
      const right = [];
      run.forEach(({ p, w }, i) => {
        const a = run[Math.max(0, i - 1)].p;
        const b = run[Math.min(run.length - 1, i + 1)].p;
        const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const nx = (-(b[1] - a[1]) / length) * (w / 2);
        const ny = ((b[0] - a[0]) / length) * (w / 2);
        left.push([p[0] + nx, p[1] + ny]);
        right.unshift([p[0] - nx, p[1] - ny]);
      });
      path += polygon([...left, ...right]);
    }
    run = [];
  };
  for (const p of points) {
    const w = widthAt(p);
    if (w < thinnest) flush();
    else run.push({ p, w });
  }
  flush();
  return path ? `<path d="${path}" fill="${color}"/>` : "";
}

/** Parallel engraved lines over a box. tone(x, y) runs from 0 (bare) to 1 (nearly solid). */
export function hatch(
  [x, y, w, h],
  { angle = 45, gap = 13, tone, color = INK, heaviest = 0.72, step = 9 },
) {
  const [cx, cy] = [x + w / 2, y + h / 2];
  const reach = Math.hypot(w, h) / 2;
  const [ux, uy] = [Math.cos(rad(angle)), Math.sin(rad(angle))];
  let out = "";
  for (let offset = -reach; offset <= reach; offset += gap) {
    const points = [];
    for (let along = -reach; along <= reach; along += step) {
      points.push([
        cx + ux * along - uy * offset,
        cy + uy * along + ux * offset,
      ]);
    }
    out += swell(
      points,
      ([px, py]) =>
        px < x - gap || px > x + w + gap || py < y - gap || py > y + h + gap
          ? 0
          : clamp01(tone(px, py)) * gap * heaviest,
      color,
    );
  }
  return out;
}

/** Concentric engraved rings. tone(degrees, radius) from 0 to 1. */
export function rings(
  cx,
  cy,
  from,
  to,
  { gap = 11, tone, color = INK, heaviest = 0.7 },
) {
  let out = "";
  for (let r = from; r <= to; r += gap) {
    const steps = Math.max(48, Math.round(r / 3));
    const points = Array.from({ length: steps + 1 }, (_, i) =>
      polar(cx, cy, r, (i / steps) * 360),
    );
    out += swell(
      points,
      ([px, py]) =>
        clamp01(tone((Math.atan2(py - cy, px - cx) * 180) / Math.PI, r)) *
        gap *
        heaviest,
      color,
    );
  }
  return out;
}

/** Hand-placed looking dots, larger where the tone is darker. */
export function stipple(
  [x, y, w, h],
  { gap = 15, tone, color = INK, largest = 0.42 },
) {
  let out = "";
  let row = 0;
  for (let py = y; py < y + h; py += gap * 0.86, row += 1) {
    for (let px = x + (row % 2 ? gap / 2 : 0); px < x + w; px += gap) {
      const jitter = Math.sin(px * 12.99 + py * 78.23) * 43758.5453;
      const shift = (jitter - Math.floor(jitter) - 0.5) * gap * 0.35;
      const r = clamp01(tone(px, py)) * gap * largest;
      if (r > 0.9) out += circle(px + shift, py - shift, r);
    }
  }
  return `<path d="${out}" fill="${color}"/>`;
}

/** The woven rosette line used on engraved certificates: several waves sharing one ring. */
export function guilloche(
  cx,
  cy,
  radius,
  amplitude,
  petals,
  strands,
  width = 2.6,
  color = INK,
) {
  let out = "";
  for (let s = 0; s < strands; s += 1) {
    const points = Array.from({ length: 721 }, (_, i) => {
      const degrees = i / 2;
      return polar(
        cx,
        cy,
        radius +
          amplitude * Math.sin(rad(degrees * petals + (360 / strands) * s)),
        degrees,
      );
    });
    out += polyline(points);
  }
  return `<path d="${out}" fill="none" stroke="${color}" stroke-width="${width}"/>`;
}

export const beads = (cx, cy, r, count, size, color = INK) =>
  `<path d="${Array.from({ length: count }, (_, i) => circle(...polar(cx, cy, r, (i / count) * 360), size)).join("")}" fill="${color}"/>`;

/** Wraps a scene so its edges wander like a hand-cut block and its ink breaks up slightly. */
export function sheet(width, height, content, { rough = 3, dry = true } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
<filter id="press" x="0" y="0" width="${width}" height="${height}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
  <feTurbulence type="fractalNoise" baseFrequency="0.011" numOctaves="2" seed="7" result="wander"/>
  <feDisplacementMap in="SourceGraphic" in2="wander" scale="${rough * 3.4}" xChannelSelector="R" yChannelSelector="G" result="cut"/>
  <feTurbulence type="fractalNoise" baseFrequency="0.09" numOctaves="2" seed="3" result="tooth"/>
  <feDisplacementMap in="cut" in2="tooth" scale="${rough}" xChannelSelector="G" yChannelSelector="R" result="inked"/>
  ${
    dry
      ? `<feTurbulence type="fractalNoise" baseFrequency="0.32" numOctaves="3" seed="11"/>
  <feColorMatrix type="matrix" values="0 0 0 0 0.961  0 0 0 0 0.922  0 0 0 0 0.843  0 -9 0 0 2.75" result="speck"/>
  <feComposite in="speck" in2="inked" operator="in" result="wear"/>
  <feMerge><feMergeNode in="inked"/><feMergeNode in="wear"/></feMerge>`
      : ""
  }
</filter>
<g filter="url(#press)">${content}</g></svg>`;
}
