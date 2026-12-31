// Small matchbox labels, one for each type of group.
import {
  BRASS,
  CHAI,
  CREAM,
  FOREST,
  INK,
  LEAF,
  PAPER,
  VERMILION,
  circle,
  clipped,
  fill,
  hatch,
  line,
  polar,
  polygon,
  printed,
  sheet,
} from "./engrave.mjs";
import { chaiGlass, coinStack } from "./objects.mjs";

const SIZE = 240;
const rect = (x, y, w, h) => `M${x} ${y}h${w}v${h}h${-w}Z`;

/** Ground colour, a few rays and a printed frame around one object. */
function label(ground, ray, object) {
  const rays = Array.from({ length: 16 }, (_, i) =>
    polygon([
      [120, 130],
      polar(120, 130, 220, i * 22.5),
      polar(120, 130, 220, i * 22.5 + 11),
    ]),
  ).join("");
  return [
    SIZE,
    SIZE,
    sheet(
      SIZE,
      SIZE,
      fill(rect(0, 0, SIZE, SIZE), ground) +
        fill(rays, ray) +
        object +
        line(rect(13, 13, SIZE - 26, SIZE - 26), 5, PAPER),
      { rough: 1.4, dry: false },
    ),
  ];
}

const wheel = (x, y, r) =>
  fill(circle(x, y, r), INK) + fill(circle(x, y, r * 0.45), PAPER);

const rickshaw = () => {
  const cab =
    "M46 176Q40 142 60 128L84 72Q88 58 104 56L176 58Q194 60 196 82L200 176Z";
  const lower =
    "M46 176Q40 142 60 128L104 128L104 152L150 152L150 122L199 122L200 176Z";
  const door = "M104 74L150 74L150 152L104 152L104 128Z";
  const windscreen = "M70 122L88 80L96 80L96 122Z";
  return (
    printed(
      fill(cab, BRASS) + fill(lower, VERMILION),
      clipped(
        cab,
        hatch([46, 54, 156, 66], {
          angle: 90,
          gap: 8,
          tone: (x) => (x - 146) / 60,
        }),
      ) +
        line("M80 72L190 72", 5) +
        fill(door, INK) +
        fill("M116 118h34v12h-34Z", CREAM) +
        fill(windscreen, CREAM) +
        line(windscreen, 6) +
        clipped(
          lower,
          hatch([40, 122, 162, 56], {
            angle: 0,
            gap: 8,
            tone: (_x, y) => (y - 144) / 40,
          }),
        ) +
        line(lower, 6) +
        line(cab, 7) +
        fill(circle(56, 146, 7), CREAM) +
        line(circle(56, 146, 7), 4),
      [2, 2],
    ) +
    wheel(70, 182, 18) +
    wheel(172, 182, 18)
  );
};

const house = () => {
  const wall = rect(62, 104, 116, 92);
  const roof = "M44 108L120 50L196 108Z";
  const door = "M100 196L100 150Q120 126 140 150L140 196Z";
  return (
    printed(
      fill(wall, CREAM) + fill(roof, VERMILION) + fill(door, FOREST),
      clipped(
        wall,
        hatch([62, 104, 116, 92], {
          angle: 90,
          gap: 8,
          tone: (x, y) => Math.max((x - 140) / 50, 0.8 - (y - 104) / 14),
        }),
      ) +
        clipped(
          roof,
          hatch([44, 50, 152, 60], { angle: 0, gap: 9, tone: () => 0.5 }),
        ) +
        line(wall, 7) +
        line(roof, 8) +
        line(door, 6) +
        line(rect(74, 126, 16, 20), 5) +
        line(rect(150, 126, 16, 20), 5),
      [2, 2],
    ) + fill(circle(131, 172, 4), BRASS)
  );
};

const cricket = () => {
  const blade = "M104 88L136 88L144 196Q120 212 96 196Z";
  const handle = rect(112, 38, 16, 52);
  const ball = circle(176, 168, 25);
  return (
    `<g transform="rotate(28 120 124) translate(-14 -2)">${printed(
      fill(blade, BRASS) + fill(handle, PAPER),
      clipped(
        blade,
        hatch([94, 88, 52, 118], {
          angle: 90,
          gap: 8,
          tone: (x) => (x - 104) / 42,
        }),
      ) +
        line("M112 52l16 -6M112 66l16 -6M112 80l16 -6", 5) +
        line(handle, 6) +
        line(blade, 7),
      [2, 2],
    )}</g>` +
    printed(
      fill(ball, VERMILION),
      clipped(
        ball,
        hatch([150, 142, 52, 52], {
          angle: 45,
          gap: 8,
          tone: (x, y) => (x + y - 340) / 44,
        }),
      ) +
        line("M160 152Q180 168 164 190M171 146Q192 166 178 191", 3.5, PAPER) +
        line(ball, 7),
      [2, 2],
    )
  );
};

const tiffin = () => {
  const tins = [156, 118, 80]
    .map((y) => {
      const tin = `M74 ${y}h92v32q0 8 -8 8h-76q-8 0 -8 -8Z`;
      return printed(
        fill(tin, CREAM),
        clipped(
          tin,
          hatch([74, y, 92, 42], {
            angle: 90,
            gap: 7,
            tone: (x) => Math.max((x - 126) / 40, 0.5 - (x - 74) / 24),
          }),
        ) + line(tin, 7),
        [2, 2],
      );
    })
    .join("");
  const lid = "M74 80Q78 60 120 58Q162 60 166 80Z";
  return (
    tins +
    printed(fill(lid, BRASS), line(lid, 7), [2, 2]) +
    line("M62 176L62 66Q64 36 120 36Q176 36 178 66L178 176", 13) +
    line("M62 176L62 66Q64 36 120 36Q176 36 178 66L178 176", 4.5, BRASS)
  );
};

export const labels = {
  "group-trip": () => label(FOREST, LEAF, rickshaw()),
  "group-home": () => label(BRASS, "#DDA93A", house()),
  "group-couple": () =>
    label(
      VERMILION,
      "#A93D2B",
      chaiGlass(82, 188, 122) + chaiGlass(158, 188, 122),
    ),
  "group-friends": () => label(LEAF, FOREST, cricket()),
  "group-family": () => label(CHAI, "#B96A2F", tiffin()),
  "group-other": () =>
    label(FOREST, LEAF, coinStack(120, 182, 62, 5, { height: 19 })),
};
