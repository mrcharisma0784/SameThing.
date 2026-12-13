import { useMemo, useSyncExternalStore } from "react";

export type InstantMatchPrefs = {
  enabled: boolean;
  gender: "woman" | "man" | null;
  minAge: number | null;
  maxAge: number | null;
};

const CHANGE_EVENT = "samething:instant-match-change";
const OFF: InstantMatchPrefs = { enabled: false, gender: null, minAge: null, maxAge: null };
// Per account, so a second person signing in on this device starts with it off.
const key = (userId: string) => `samething:instant-match:${userId}:v1`;
const memory = new Map<string, string>();

function read(userId: string): string {
  try {
    return window.localStorage.getItem(key(userId)) ?? "";
  } catch {
    return memory.get(userId) ?? "";
  }
}

export function setInstantMatchPrefs(userId: string, prefs: InstantMatchPrefs): void {
  const raw = JSON.stringify(prefs);
  memory.set(userId, raw);
  try {
    window.localStorage.setItem(key(userId), raw);
  } catch {
    // Storage unavailable: the choice lasts for this page session.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function subscribe(notify: () => void) {
  window.addEventListener(CHANGE_EVENT, notify);
  window.addEventListener("storage", notify);
  return () => {
    window.removeEventListener(CHANGE_EVENT, notify);
    window.removeEventListener("storage", notify);
  };
}

export function useInstantMatchPrefs(userId: string | undefined): InstantMatchPrefs {
  const raw = useSyncExternalStore(
    subscribe,
    () => (userId ? read(userId) : ""),
    () => "",
  );
  return useMemo(() => {
    try {
      return raw ? { ...OFF, ...(JSON.parse(raw) as Partial<InstantMatchPrefs>) } : OFF;
    } catch {
      return OFF;
    }
  }, [raw]);
}
