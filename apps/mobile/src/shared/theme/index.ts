/** Chillar's visual tokens. See CHILLAR_DESIGN.md at the repository root. */
export const colors = {
  paper: "#F5EBD7",
  canvas: "#FBF7EE",
  surface: "#FFFDF8",
  ink: "#24231F",
  muted: "#605B50",
  line: "#D8CEBB",
  /** Input borders, which need more contrast than a divider. */
  field: "#8C8370",
  primary: "#244B35",
  primaryPressed: "#1A3827",
  /** Selected and pressed areas. */
  tint: "#E6ECDD",
  accent: "#BC4935",
  brass: "#E5B849",
  /** The red margin rule of a paper account book. */
  margin: "#E2A99C",
  positive: "#25633E",
  negative: "#9E3029",
  dangerBackground: "#F9E6DF",
  warningBackground: "#F8E8BC",
  warning: "#704B12",
} as const;

export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;
export const radius = { control: 6, panel: 10, pill: 999 } as const;

/** Each weight is its own file, so choose a family here instead of setting fontWeight. */
export const fonts = {
  display: "BricolageGrotesque_800ExtraBold",
  heading: "BricolageGrotesque_700Bold",
  body: "Manrope_500Medium",
  strong: "Manrope_600SemiBold",
  bold: "Manrope_700Bold",
} as const;

/** App content stops growing here; wide screens get margins instead of long lines. */
export const CONTENT_WIDTH = 680;
/** From this width the welcome screen puts its picture beside the text. */
export const WIDE_SCREEN = 840;
export const TOUCH_TARGET = 44;
