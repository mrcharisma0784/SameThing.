import { useEffect, useRef, useState } from "react";
import { useDevicePref } from "@/lib/device-prefs";

const IDLE_MS = 30_000;
const DOUBLE_TAP_MS = 350;

/** Frosts the whole screen after leaving the app or a while without touching it. Double tap reveals. */
export function ScreenShield() {
  const enabled = useDevicePref("screen-shield");
  const [active, setActive] = useState(false);
  const lastTap = useRef(0);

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
  const onTap = () => {
    const now = Date.now();
    if (now - lastTap.current < DOUBLE_TAP_MS) {
      lastTap.current = 0;
      setActive(false);
    } else {
      lastTap.current = now;
    }
  };

  // Covers the page so the revealing taps cannot also press something underneath.
  return (
    <button
      type="button"
      aria-label="Double tap to reveal"
      onClick={onTap}
      className="fixed inset-0 z-[200] flex touch-none select-none items-center justify-center bg-background/40 backdrop-blur-2xl backdrop-saturate-150"
    >
      <span className="rounded-full border border-border/60 bg-card/70 px-4 py-2 text-xs text-muted-foreground shadow-lg">
        Double tap to reveal
      </span>
    </button>
  );
}
