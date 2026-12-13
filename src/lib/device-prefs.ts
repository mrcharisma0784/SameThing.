import { useSyncExternalStore } from "react";

export type DevicePref = "screen-shield" | "data-saver";

const CHANGE_EVENT = "samething:device-pref-change";
const key = (pref: DevicePref) => `samething:${pref}:v1`;
const memory = new Map<DevicePref, boolean>();

function read(pref: DevicePref): boolean {
  try {
    return window.localStorage.getItem(key(pref)) === "on";
  } catch {
    return memory.get(pref) ?? false;
  }
}

export function setDevicePref(pref: DevicePref, on: boolean): void {
  memory.set(pref, on);
  try {
    window.localStorage.setItem(key(pref), on ? "on" : "off");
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

/** Both settings are opt-in. `serverValue` is what renders before the browser is known. */
export function useDevicePref(pref: DevicePref, serverValue = false): boolean {
  return useSyncExternalStore(
    subscribe,
    () => read(pref),
    () => serverValue,
  );
}
