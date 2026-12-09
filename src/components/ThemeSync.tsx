import { useEffect } from "react";
import { Toaster } from "@/components/ui/sonner";
import { useAuth } from "@/hooks/use-auth";
import { useAppearance } from "@/hooks/use-appearance";
import { APPLIED_THEME_KEY, themeColorFor } from "@/lib/appearance";

/**
 * Applies the final look to <html>: palette (account) + Mode and High contrast (this device).
 * An inline boot script in <head> sets the same values before first paint.
 */
export function ThemeSync() {
  const { user, profile, loading } = useAuth();
  const { ready, resolved } = useAppearance();
  const { theme, dark, highContrast } = resolved;
  // While a signed-in user's profile is still loading, keep what the boot script applied
  // instead of flashing the default palette.
  const waitingForProfile = loading || Boolean(user && !profile);

  useEffect(() => {
    if (typeof document === "undefined" || !ready || waitingForProfile) return;
    const root = document.documentElement;
    root.dataset.theme = theme;
    root.dataset.contrast = highContrast ? "high" : "normal";
    root.classList.toggle("dark", dark);
    const color = themeColorFor(resolved);
    document
      .querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')
      .forEach((meta) => (meta.content = color));
    try {
      window.localStorage.setItem(APPLIED_THEME_KEY, theme);
    } catch {
      // Only used to avoid a flash on the next visit.
    }
  }, [ready, waitingForProfile, theme, dark, highContrast, resolved]);

  return null;
}

/** Toasts follow the resolved light/dark look. */
export function ThemedToaster() {
  const { resolved } = useAppearance();
  return <Toaster position="top-center" theme={resolved.dark ? "dark" : "light"} />;
}
