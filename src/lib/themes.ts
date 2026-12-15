// App themes. "noir" is the free default theme. Others (including the original "ember") are PremiumThing only.
export type ThemeKey =
  | "ember"
  | "daylight"
  | "midnight"
  | "paper"
  | "moss"
  | "plum"
  | "noir"
  | "ocean"
  | "sunset"
  | "crimson"
  | "rose"
  | "glacier"
  | "mocha";

/** Themes with a light background (everything else is dark). */
export const LIGHT_THEMES: ThemeKey[] = ["daylight", "paper", "rose", "glacier"];

/** Free base themes used when the chosen Mode (light/dark/system) doesn't match a palette. */
export const DARK_BASE_THEME: ThemeKey = "noir";
export const LIGHT_BASE_THEME: ThemeKey = "daylight";

export function isLightTheme(v: string): boolean {
  return (LIGHT_THEMES as string[]).includes(v);
}

export const THEMES: Array<{
  key: ThemeKey;
  name: string;
  hint: string;
  premium: boolean;
  swatch: [string, string, string];
}> = [
  {
    key: "noir",
    name: "Noir.",
    hint: "Pure monochrome. Nothing but contrast.",
    premium: false,
    swatch: ["#070707", "#151515", "#f1f1ef"],
  },
  {
    key: "daylight",
    name: "Daylight.",
    hint: "Clean light — white cards, cool slate accent.",
    premium: false,
    swatch: ["#fafbfc", "#ffffff", "#3d4f6b"],
  },
  {
    key: "ember",
    name: "Ember.",
    hint: "The original — warm dark, beige accent.",
    premium: true,
    swatch: ["#0f0e0c", "#1a1917", "#c8b8a2"],
  },
  {
    key: "midnight",
    name: "Midnight.",
    hint: "Cool slate blue, quiet and late.",
    premium: true,
    swatch: ["#0b1018", "#141c28", "#8fb3d9"],
  },
  {
    key: "paper",
    name: "Paper.",
    hint: "Off-white, printed, almost analogue.",
    premium: true,
    swatch: ["#f6f4ee", "#fffdf8", "#8a6a45"],
  },
  {
    key: "moss",
    name: "Moss.",
    hint: "Forest dark, quiet green glow.",
    premium: true,
    swatch: ["#07120f", "#10352a", "#8fd9b3"],
  },
  {
    key: "plum",
    name: "Plum.",
    hint: "Late-night violet, soft and moody.",
    premium: true,
    swatch: ["#100b1d", "#25163b", "#b58bea"],
  },
  {
    key: "ocean",
    name: "Ocean.",
    hint: "Deep teal, cold water and sea glass.",
    premium: true,
    swatch: ["#06161a", "#0e2d34", "#6fd6d0"],
  },
  {
    key: "sunset",
    name: "Sunset.",
    hint: "Burnt orange dusk, warm and glowing.",
    premium: true,
    swatch: ["#170d09", "#2e1a12", "#f0925a"],
  },
  {
    key: "crimson",
    name: "Crimson.",
    hint: "Dark wine red, bold and a little dramatic.",
    premium: true,
    swatch: ["#14080a", "#2c1015", "#e5707e"],
  },
  {
    key: "mocha",
    name: "Mocha.",
    hint: "Coffee brown, cosy and low-contrast.",
    premium: true,
    swatch: ["#140f0c", "#2a1f19", "#d2a679"],
  },
  {
    key: "rose",
    name: "Rose.",
    hint: "Light blush pink, soft and airy.",
    premium: true,
    swatch: ["#fbf3f3", "#fffafa", "#b24a64"],
  },
  {
    key: "glacier",
    name: "Glacier.",
    hint: "Light icy blue, crisp and clean.",
    premium: true,
    swatch: ["#f1f6fa", "#fbfdff", "#2f6f9f"],
  },
];

export const DEFAULT_THEME: ThemeKey = "noir";

export function isValidTheme(v: string): v is ThemeKey {
  return THEMES.some((t) => t.key === v);
}

export function isPremiumTheme(v: string): boolean {
  return THEMES.some((t) => t.key === v && t.premium);
}
