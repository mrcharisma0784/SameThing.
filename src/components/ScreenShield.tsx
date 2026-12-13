import { useEffect, useState } from "react";
import { useDevicePref } from "@/lib/device-prefs";

const IDLE_MS = 30_000;

/** Blurs Thing text after leaving the app or a while without touching it. One tap reveals. */
export function ScreenShield() {
  const enabled = useDevicePref("screen-shield");
  const [active, setActive] = useState(false);

  useEffect(() => {
    document.documentElement.toggleAttribute("data-shield", enabled && active);
    return () => document.documentElement.removeAttribute("data-shield");
  }, [enabled, active]);

  useEffect(() => {
    if (!enabled) {
      setActive(false);
      return;
    }
    let timer = 0;
    const arm = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setActive(true), IDLE_MS);
    };
    const hide = () => setActive(true);
    const onVisibility = () => (document.hidden ? hide() : arm());
    const events = ["pointerdown", "keydown", "scroll", "touchmove"] as const;
    events.forEach((e) => window.addEventListener(e, arm, { passive: true, capture: true }));
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", hide);
    arm();
    return () => {
      window.clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, arm, { capture: true }));
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", hide);
    };
  }, [enabled]);

  if (!enabled || !active) return null;
  // Covers the page so the revealing tap cannot also press something underneath.
  return (
    <button
      type="button"
      aria-label="Tap to reveal"
      onClick={() => setActive(false)}
      className="fixed inset-0 z-[200] flex items-end justify-center pb-28"
    >
      <span className="rounded-full border border-border bg-card px-4 py-2 text-xs text-muted-foreground shadow-lg">
        Tap to reveal
      </span>
    </button>
  );
}
