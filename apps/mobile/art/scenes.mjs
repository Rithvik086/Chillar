// Every picture in the app. Each entry is: file name, then width, height and SVG.
import { pathToFileURL } from "node:url";
import {
  BRASS,
  FOREST,
  INK,
  PAPER,
  VERMILION,
  clipped,
  ellipse,
  fill,
  hatch,
  line,
  polar,
  polygon,
  sector,
  sheet,
} from "./engrave.mjs";
import { icons } from "./icons.mjs";
import { labels } from "./labels.mjs";
import {
  chaiGlass,
  coinPiece,
  coinStack,
  ledger,
  receipt,
  steam,
} from "./objects.mjs";

const RAY = "#A93D2B";
const COIN = { x: 660, y: 560, r: 430 };
/** The share that is pulled out of the coin. */
const SHARE = { from: -64, to: -10 };

const svg = (width, height, content, viewBox = `0 0 ${width} ${height}`) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${viewBox}">${content}</svg>`;

const groundShadow = (cx, cy, rx, ry) =>
  clipped(
    ellipse(cx, cy, rx, ry),
    hatch([cx - rx, cy - ry, rx * 2, ry * 2], {
      angle: 0,
      gap: 12,
      tone: (x, y) => 1.5 - 1.5 * Math.hypot((x - cx) / rx, (y - cy) / ry),
    }),
  );

const raysFrom = (cx, cy, reach) =>
  Array.from({ length: 36 }, (_, i) =>
    polygon([
      [cx, cy],
      polar(cx, cy, reach, i * 10),
      polar(cx, cy, reach, i * 10 + 5),
    ]),
  ).join("");

/** The brand mark: a coin with one share pulled out, which leaves a C. */
function mark(cx, cy, r, { coin, share = coin, outline = 0 }) {
  const [from, to] = [-68, -6];
  const pull = r * 0.2;
  const [sx, sy] = polar(cx, cy, pull, (from + to) / 2);
  const c = sector(cx, cy, r, to, from + 360, r * 0.4);
  const piece = sector(sx, sy, r, from + 3, to - 3, r * 0.4);
  const edge = outline
    ? `stroke="${INK}" stroke-width="${outline}" stroke-linejoin="round"`
    : "";
  return `<path d="${c}" fill="${coin}" ${edge}/><path d="${piece}" fill="${share}" ${edge}/>`;
}

/** The wordmark: heavy lowercase with a coin for the dot of the i, corners softened like old type. */
function wordmark(ink, dot) {
  const font = pathToFileURL(
    new URL(
      "../assets/fonts/BricolageGrotesque_800ExtraBold.ttf",
      import.meta.url,
    ).pathname,
  );
  return [
    600,
    186,
    svg(
      600,
      186,
      `<style>@font-face{font-family:B;src:url(${font})}</style>
<filter id="soft" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="3.2"/>
<feComponentTransfer><feFuncA type="linear" slope="9" intercept="-4"/></feComponentTransfer></filter>
<g filter="url(#soft)"><text x="4" y="160" font-family="B" font-size="196" letter-spacing="-8" fill="${ink}">chıllar</text></g>
<circle cx="254" cy="25" r="20" fill="${dot}"/>`,
    ),
  ];
}

const appIcon = (content, size = 1024) => [
  size,
  size,
  svg(size, size, content, "0 0 1024 1024"),
];
const iconGround =
  fill("M0 0h1024v1024h-1024Z", VERMILION) + fill(raysFrom(512, 512, 800), RAY);

export const scenes = {
  // The hero layers share one canvas, so the app can stack them and slide the share out.
  "art/hero-coin": () => [
    1400,
    1400,
    sheet(
      1400,
      1400,
      coinPiece(COIN.x, COIN.y, COIN.r, SHARE.to, SHARE.from + 360),
    ),
  ],
  "art/hero-share": () => [
    1400,
    1400,
    sheet(1400, 1400, coinPiece(COIN.x, COIN.y, COIN.r, SHARE.from, SHARE.to)),
  ],
  "art/hero-table": () => [
    1400,
    1400,
    sheet(
      1400,
      1400,
      groundShadow(700, 1290, 690, 84) +
        receipt(975, 725, 235, 470, 8) +
        ledger(60, 985, 560, 210, -7, FOREST) +
        coinStack(1185, 1290, 118, 4) +
        steam(590, 985, 190) +
        chaiGlass(590, 1270, 270) +
        chaiGlass(815, 1322, 270),
    ),
  ],
  "art/hero-rays": () => [
    1400,
    1400,
    svg(1400, 1400, fill(raysFrom(700, 700, 1050), RAY)),
    "flat",
  ],

  // Empty states.
  "art/empty-groups": () => {
    const rack = "M70 392L70 300M650 392L650 300M70 392L650 392M70 300L650 300";
    const handle = "M190 300C190 40 530 40 530 300";
    return [
      720,
      480,
      sheet(
        720,
        480,
        groundShadow(360, 412, 350, 46) +
          line(handle, 22) +
          line(handle, 9, PAPER) +
          chaiGlass(170, 398, 200) +
          chaiGlass(360, 398, 200) +
          chaiGlass(550, 398, 200) +
          line(rack, 22) +
          line(rack, 9, PAPER),
        { rough: 2 },
      ),
    ];
  },
  "art/empty-expenses": () => [
    720,
    480,
    sheet(
      720,
      480,
      groundShadow(360, 420, 350, 46) +
        receipt(420, 78, 170, 310, 7, 5) +
        ledger(50, 270, 390, 120, -5, FOREST) +
        coinStack(600, 420, 70, 3),
      { rough: 2 },
    ),
  ],

  ...Object.fromEntries(
    Object.entries(labels).map(([name, draw]) => [`art/${name}`, draw]),
  ),

  // A seamless tile of paper fibre.
  "art/paper-grain": () => [
    256,
    256,
    svg(
      256,
      256,
      `<filter id="g" x="0" y="0" width="100%" height="100%">
<feTurbulence type="fractalNoise" baseFrequency="0.7 0.5" numOctaves="3" seed="5" stitchTiles="stitch"/>
<feColorMatrix type="matrix" values="0 0 0 0 0.35  0 0 0 0 0.25  0 0 0 0 0.12  0 0.9 0 0 -0.4"/></filter>
<rect width="256" height="256" filter="url(#g)"/>`,
    ),
  ],

  "art/wordmark": () => wordmark(INK, VERMILION),
  ...icons,

  // App icons. Android crops its layers to a circle or square, so the mark stays well inside.
  "icon.png": () =>
    appIcon(iconGround + mark(482, 548, 360, { coin: BRASS, outline: 32 })),
  "android-icon-background.png": () => appIcon(iconGround, 512),
  "android-icon-foreground.png": () =>
    appIcon(mark(497, 530, 225, { coin: BRASS, outline: 24 }), 512),
  "android-icon-monochrome.png": () =>
    appIcon(mark(497, 530, 225, { coin: "#000" }), 432),
  // Android shows this one in the status bar, by its outline only.
  "notification-icon.png": () =>
    appIcon(mark(470, 560, 440, { coin: "#fff" }), 96),
  "favicon.png": () =>
    appIcon(mark(470, 560, 420, { coin: BRASS, outline: 56 }), 48),
};
