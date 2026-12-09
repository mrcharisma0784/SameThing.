import { useEffect, useMemo, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { effectivePlan } from "@/lib/premium";
import {
  APPEARANCE_EVENT,
  readColorMode,
  readContrastPref,
  resolveAppearance,
  type ColorMode,
  type ContrastPref,
  type ResolvedAppearance,
} from "@/lib/appearance";

export type AppearanceState = {
  /** false until the browser-stored choices and device settings have been read. */
  ready: boolean;
  mode: ColorMode | null;
  contrast: ContrastPref;
  systemDark: boolean;
  systemMoreContrast: boolean;
  resolved: ResolvedAppearance;
};

/** Combines the account palette, the device-stored Mode / High contrast and the OS settings. */
export function useAppearance(): AppearanceState {
  const { profile } = useAuth();
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<ColorMode | null>(null);
  const [contrast, setContrast] = useState<ContrastPref>("system");
  const [systemDark, setSystemDark] = useState(true);
  const [systemMoreContrast, setSystemMoreContrast] = useState(false);

  useEffect(() => {
    const sync = () => {
      setMode(readColorMode());
      setContrast(readContrastPref());
    };
    const darkQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const contrastQuery = window.matchMedia("(prefers-contrast: more)");
    const syncSystem = () => {
      setSystemDark(darkQuery.matches);
      setSystemMoreContrast(contrastQuery.matches);
    };
    sync();
    syncSystem();
    setReady(true);
    window.addEventListener(APPEARANCE_EVENT, sync);
    window.addEventListener("storage", sync); // another tab changed it
    darkQuery.addEventListener("change", syncSystem);
    contrastQuery.addEventListener("change", syncSystem);
    return () => {
      window.removeEventListener(APPEARANCE_EVENT, sync);
      window.removeEventListener("storage", sync);
      darkQuery.removeEventListener("change", syncSystem);
      contrastQuery.removeEventListener("change", syncSystem);
    };
  }, []);

  const isPremium = effectivePlan(profile) === "premium";
  const palette = profile?.theme ?? null;
  const resolved = useMemo(
    () => resolveAppearance({ palette, isPremium, mode, contrast, systemDark, systemMoreContrast }),
    [palette, isPremium, mode, contrast, systemDark, systemMoreContrast],
  );
  return { ready, mode, contrast, systemDark, systemMoreContrast, resolved };
}
