// One-colour interface icons on a 24-unit grid. The app tints them.
const stroke = (d) =>
  `<path d="${d}" fill="none" stroke="#000" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>`;

const drawings = {
  home: stroke(
    "M3.5 11L12 3.8L20.5 11M5.6 9.6V20H18.4V9.6M9.8 20v-4.4q2.2 -2.8 4.4 0V20",
  ),
  groups: stroke(
    "M9 11.2a3.4 3.4 0 1 0 0 -6.8a3.4 3.4 0 0 0 0 6.8ZM2.8 19.6q0 -5.4 6.2 -5.4t6.2 5.4M16 4.8a3.2 3.2 0 0 1 0 6.1M17.6 14.4q3.6 .9 3.6 5.2",
  ),
  activity: stroke(
    "M5 3.6H19V20.4L16.7 18.7L14.3 20.4L12 18.7L9.7 20.4L7.3 18.7L5 20.4ZM8.8 8.2h6.4M8.8 12.2h3.6",
  ),
  profile: stroke(
    "M12 11.6a4 4 0 1 0 0 -8a4 4 0 0 0 0 8ZM4.4 20.2q0 -5.6 7.6 -5.6t7.6 5.6",
  ),
  back: stroke("M14.8 5L8 12L14.8 19"),
  plus: stroke("M12 5V19M5 12H19"),
  close: stroke("M6 6L18 18M18 6L6 18"),
  check: stroke("M4.8 12.8L9.8 17.6L19.2 6.8"),
  invite: stroke(
    "M10 11.2a3.6 3.6 0 1 0 0 -7.2a3.6 3.6 0 0 0 0 7.2ZM3.4 20q0 -5.8 6.6 -5.8q2.2 0 3.8 .8M18 13.6V20.4M14.6 17H21.4",
  ),
  payment: stroke(
    "M4 8.4H19.4M15.6 4.6L19.4 8.4L15.6 12.2M20 15.6H4.6M8.4 11.8L4.6 15.6L8.4 19.4",
  ),
  void: stroke(
    "M12 20.4a8.4 8.4 0 1 0 0 -16.8a8.4 8.4 0 0 0 0 16.8ZM6.2 6.2L17.8 17.8",
  ),
};

export const icons = Object.fromEntries(
  Object.entries(drawings).map(([name, drawing]) => [
    `icons/${name}`,
    () => [
      72,
      72,
      `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72" viewBox="0 0 24 24">${drawing}</svg>`,
    ],
  ]),
);
