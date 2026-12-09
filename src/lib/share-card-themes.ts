export type SharePaletteKey =
  | "ember"
  | "moss"
  | "night"
  | "violet"
  | "ink"
  | "slate"
  | "ocean"
  | "rose"
  | "sunset"
  | "gold"
  | "paper"
  | "sage"
  | "sky"
  | "blush";

export type ShareFontKey =
  "editorial" | "clean" | "mono" | "classic" | "book" | "modern" | "rounded" | "bold" | "script";

export type SharePalette = {
  label: string;
  start: string;
  middle: string;
  end: string;
  ink: string;
  muted: string;
  accent: string;
  line: string;
  swatch: string;
};

export const SHARE_PALETTES: Record<SharePaletteKey, SharePalette> = {
  ember: {
    label: "Ember",
    start: "#261a14",
    middle: "#5a3823",
    end: "#0d0b0a",
    ink: "#f7efe4",
    muted: "rgba(247,239,228,.68)",
    accent: "#e2b86d",
    line: "rgba(235,205,157,.28)",
    swatch: "#b8784d",
  },
  moss: {
    label: "Moss",
    start: "#17221d",
    middle: "#304b3a",
    end: "#0a0d0b",
    ink: "#edf4e9",
    muted: "rgba(237,244,233,.68)",
    accent: "#b8d39a",
    line: "rgba(196,224,175,.28)",
    swatch: "#88aa75",
  },
  night: {
    label: "Night",
    start: "#111921",
    middle: "#23394b",
    end: "#070a0d",
    ink: "#edf4f8",
    muted: "rgba(237,244,248,.68)",
    accent: "#9fc6d8",
    line: "rgba(188,221,235,.28)",
    swatch: "#6f9ab0",
  },
  violet: {
    label: "Violet",
    start: "#211827",
    middle: "#4b315b",
    end: "#0c090f",
    ink: "#f4edf8",
    muted: "rgba(244,237,248,.68)",
    accent: "#d0a9de",
    line: "rgba(225,193,235,.28)",
    swatch: "#a87bbb",
  },
  ink: {
    label: "Ink",
    start: "#101010",
    middle: "#1b1b1b",
    end: "#050505",
    ink: "#f6f6f4",
    muted: "rgba(246,246,244,.66)",
    accent: "#ffffff",
    line: "rgba(255,255,255,.2)",
    swatch: "#2b2b2b",
  },
  slate: {
    label: "Slate",
    start: "#1a2027",
    middle: "#2f3a46",
    end: "#0e1216",
    ink: "#eef2f6",
    muted: "rgba(238,242,246,.66)",
    accent: "#a9b9cb",
    line: "rgba(190,205,222,.26)",
    swatch: "#667789",
  },
  ocean: {
    label: "Ocean",
    start: "#07202b",
    middle: "#0e4860",
    end: "#041117",
    ink: "#e9f6fb",
    muted: "rgba(233,246,251,.68)",
    accent: "#7fd0e8",
    line: "rgba(150,220,240,.26)",
    swatch: "#2a8aa8",
  },
  rose: {
    label: "Rose",
    start: "#2a1519",
    middle: "#6a2f3f",
    end: "#120709",
    ink: "#fbeef0",
    muted: "rgba(251,238,240,.68)",
    accent: "#f2a8b6",
    line: "rgba(245,180,195,.28)",
    swatch: "#c4566e",
  },
  sunset: {
    label: "Sunset",
    start: "#2b1320",
    middle: "#9c4a3b",
    end: "#150a0c",
    ink: "#fff1e6",
    muted: "rgba(255,241,230,.7)",
    accent: "#ffc47d",
    line: "rgba(255,200,150,.28)",
    swatch: "#e0773f",
  },
  gold: {
    label: "Gold",
    start: "#1a1508",
    middle: "#4a3a0f",
    end: "#0a0802",
    ink: "#fbf4dc",
    muted: "rgba(251,244,220,.68)",
    accent: "#f2cf63",
    line: "rgba(240,210,110,.28)",
    swatch: "#c9a227",
  },
  paper: {
    label: "Paper",
    start: "#f7f2e8",
    middle: "#efe6d4",
    end: "#e6dac2",
    ink: "#231d15",
    muted: "rgba(35,29,21,.62)",
    accent: "#9a5b2e",
    line: "rgba(35,29,21,.16)",
    swatch: "#e6dac2",
  },
  sage: {
    label: "Sage",
    start: "#eef3e8",
    middle: "#dbe6d2",
    end: "#c8d9bd",
    ink: "#1d2a1c",
    muted: "rgba(29,42,28,.62)",
    accent: "#4a7545",
    line: "rgba(29,42,28,.16)",
    swatch: "#a9c49c",
  },
  sky: {
    label: "Sky",
    start: "#eaf2f9",
    middle: "#d5e6f3",
    end: "#c0daec",
    ink: "#14232f",
    muted: "rgba(20,35,47,.62)",
    accent: "#2c6b96",
    line: "rgba(20,35,47,.16)",
    swatch: "#9cc3de",
  },
  blush: {
    label: "Blush",
    start: "#fcf0f0",
    middle: "#f7dede",
    end: "#f0cbcb",
    ink: "#2e1a1c",
    muted: "rgba(46,26,28,.62)",
    accent: "#b0506a",
    line: "rgba(46,26,28,.16)",
    swatch: "#eab4b8",
  },
};

export type ShareFont = {
  label: string;
  /** CSS font-family stack used on the canvas and in the picker. */
  family: string;
  /** Canvas font-style for the main text. */
  style: "normal" | "italic";
  /** Canvas font-weight for the main text. */
  weight: number;
  /** Multiplier on the base text size — some faces run small or wide. */
  scale: number;
  /** Line-height multiplier for the main text. */
  lineHeight: number;
};

export const SHARE_FONTS: Record<ShareFontKey, ShareFont> = {
  editorial: {
    label: "Editorial",
    family: `"Instrument Serif", Georgia, serif`,
    style: "italic",
    weight: 400,
    scale: 1.12,
    lineHeight: 1.22,
  },
  clean: {
    label: "Clean",
    family: `"DM Sans", Arial, sans-serif`,
    style: "normal",
    weight: 500,
    scale: 0.94,
    lineHeight: 1.3,
  },
  mono: {
    label: "Signal",
    family: `"Space Mono", "Courier New", monospace`,
    style: "normal",
    weight: 400,
    scale: 0.72,
    lineHeight: 1.4,
  },
  classic: {
    label: "Classic",
    family: `"Playfair Display", Georgia, serif`,
    style: "italic",
    weight: 500,
    scale: 0.92,
    lineHeight: 1.26,
  },
  book: {
    label: "Book",
    family: `"Lora", Georgia, serif`,
    style: "normal",
    weight: 500,
    scale: 0.9,
    lineHeight: 1.32,
  },
  modern: {
    label: "Modern",
    family: `"Space Grotesk", "DM Sans", Arial, sans-serif`,
    style: "normal",
    weight: 500,
    scale: 0.9,
    lineHeight: 1.28,
  },
  rounded: {
    label: "Soft",
    family: `"Nunito", "DM Sans", Arial, sans-serif`,
    style: "normal",
    weight: 700,
    scale: 0.92,
    lineHeight: 1.3,
  },
  bold: {
    label: "Bold",
    family: `"Archivo Black", Impact, "Arial Black", sans-serif`,
    style: "normal",
    weight: 400,
    scale: 0.78,
    lineHeight: 1.22,
  },
  script: {
    label: "Hand",
    family: `"Caveat", "Segoe Script", cursive`,
    style: "normal",
    weight: 600,
    scale: 1.3,
    lineHeight: 1.16,
  },
};

export const SHARE_PALETTE_KEYS = Object.keys(SHARE_PALETTES) as SharePaletteKey[];
export const SHARE_FONT_KEYS = Object.keys(SHARE_FONTS) as ShareFontKey[];

export function isSharePaletteKey(value: unknown): value is SharePaletteKey {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(SHARE_PALETTES, value);
}

export function isShareFontKey(value: unknown): value is ShareFontKey {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(SHARE_FONTS, value);
}

/** Stored values may be null or from an older release — always fall back safely. */
export function resolvePaletteKey(value: unknown): SharePaletteKey {
  return isSharePaletteKey(value) ? value : "ember";
}

export function resolveFontKey(value: unknown): ShareFontKey {
  return isShareFontKey(value) ? value : "editorial";
}

export const SHARE_THEME_CHANGE_COST = 5;
export const SHARE_FONT_CHANGE_COST = 2;

export function sharePaletteRequiresPremium(key: SharePaletteKey) {
  return key !== "ember";
}

export function shareThemeCost(
  currentPalette: SharePaletteKey,
  currentFont: ShareFontKey,
  nextPalette: SharePaletteKey,
  nextFont: ShareFontKey,
  premium: boolean,
) {
  if (currentPalette === nextPalette && currentFont === nextFont) return 0;
  if (premium) return 0;
  return (
    (sharePaletteRequiresPremium(nextPalette) && currentPalette !== nextPalette
      ? SHARE_THEME_CHANGE_COST
      : 0) + (currentFont !== nextFont ? SHARE_FONT_CHANGE_COST : 0)
  );
}

export const SHARE_FORMATS = [
  { key: "story", label: "Story", width: 1080, height: 1920 },
  { key: "post", label: "Post", width: 1080, height: 1350 },
] as const;

export type ShareFormat = (typeof SHARE_FORMATS)[number]["key"];
