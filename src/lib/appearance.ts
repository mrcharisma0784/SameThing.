// Device-level appearance: Mode (light / dark / system) and High contrast.
// Stored in this browser only, so it also works before sign-in and follows the device.
import {
  DARK_BASE_THEME,
  DEFAULT_THEME,
  LIGHT_BASE_THEME,
  LIGHT_THEMES,
  THEMES,
  isLightTheme,
  isPremiumTheme,
  isValidTheme,
  type ThemeKey,
} from "@/lib/themes";

export type ColorMode = "light" | "dark" | "system";
/** "system" = follow the device's "more contrast" setting until the user picks on/off. */
export type ContrastPref = "system" | "on" | "off";

export const COLOR_MODE_KEY = "samething:color-mode";
export const CONTRAST_KEY = "samething:high-contrast";
export const APPLIED_THEME_KEY = "samething:applied-theme";
export const APPEARANCE_EVENT = "samething:appearance-changed";

export function readColorMode(): ColorMode | null {
  try {
    const value = window.localStorage.getItem(COLOR_MODE_KEY);
    return value === "light" || value === "dark" || value === "system" ? value : null;
  } catch {
    return null;
  }
}

export function readContrastPref(): ContrastPref {
  try {
    const value = window.localStorage.getItem(CONTRAST_KEY);
    return value === "on" || value === "off" ? value : "system";
  } catch {
    return "system";
  }
}

function notify() {
  window.dispatchEvent(new Event(APPEARANCE_EVENT));
}

/** null clears the choice, so the palette's own brightness is used (the old behaviour). */
export function writeColorMode(mode: ColorMode | null) {
  try {
    if (mode) window.localStorage.setItem(COLOR_MODE_KEY, mode);
    else window.localStorage.removeItem(COLOR_MODE_KEY);
  } catch {
    // Without storage the choice only lasts for this page view.
  }
  notify();
}

export function writeContrastPref(pref: ContrastPref) {
  try {
    if (pref === "system") window.localStorage.removeItem(CONTRAST_KEY);
    else window.localStorage.setItem(CONTRAST_KEY, pref);
  } catch {
    // Without storage the choice only lasts for this page view.
  }
  notify();
}

export type ResolveInput = {
  /** profile.theme (palette). */
  palette: string | null | undefined;
  isPremium: boolean;
  /** null = never chosen: keep the palette's own light/dark look. */
  mode: ColorMode | null;
  contrast: ContrastPref;
  systemDark: boolean;
  systemMoreContrast: boolean;
};

export type ResolvedAppearance = { theme: ThemeKey; dark: boolean; highContrast: boolean };

export function resolveAppearance(input: ResolveInput): ResolvedAppearance {
  const raw = input.palette ?? DEFAULT_THEME;
  const palette: ThemeKey =
    isValidTheme(raw) && !(isPremiumTheme(raw) && !input.isPremium) ? raw : DEFAULT_THEME;
  const paletteIsLight = isLightTheme(palette);
  const wantLight =
    input.mode === null
      ? paletteIsLight
      : input.mode === "system"
        ? !input.systemDark
        : input.mode === "light";
  // A palette only shows when it matches the wanted brightness; otherwise the free base does.
  const theme: ThemeKey =
    wantLight === paletteIsLight ? palette : wantLight ? LIGHT_BASE_THEME : DARK_BASE_THEME;
  const highContrast =
    input.contrast === "on" || (input.contrast === "system" && input.systemMoreContrast);
  return { theme, dark: !wantLight, highContrast };
}

/** Browser chrome colour (address bar) for a resolved appearance. */
export function themeColorFor(resolved: ResolvedAppearance): string {
  if (resolved.highContrast) return resolved.dark ? "#000000" : "#ffffff";
  return THEMES.find((item) => item.key === resolved.theme)?.swatch[0] ?? "#0f0e0c";
}

/**
 * Runs in <head> before first paint so a returning visitor never sees the wrong theme flash.
 * It mirrors resolveAppearance using the last applied theme saved by ThemeSync.
 */
export const APPEARANCE_BOOT_SCRIPT = `(function(){try{var d=document.documentElement,s=window.localStorage,m=s.getItem(${JSON.stringify(COLOR_MODE_KEY)}),t=s.getItem(${JSON.stringify(APPLIED_THEME_KEY)})||${JSON.stringify(DEFAULT_THEME)},L=${JSON.stringify(LIGHT_THEMES)},q=function(x){return !!(window.matchMedia&&window.matchMedia(x).matches)},pl=L.indexOf(t)>-1,wl=m==='light'?true:m==='dark'?false:m==='system'?!q('(prefers-color-scheme: dark)'):pl,th=wl===pl?t:(wl?${JSON.stringify(LIGHT_BASE_THEME)}:${JSON.stringify(DARK_BASE_THEME)}),c=s.getItem(${JSON.stringify(CONTRAST_KEY)});d.dataset.theme=th;d.classList.toggle('dark',!wl);d.dataset.contrast=(c==='on'||(c!=='off'&&q('(prefers-contrast: more)')))?'high':'normal';}catch(e){}})();`;
