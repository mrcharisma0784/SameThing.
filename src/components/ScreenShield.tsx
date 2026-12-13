import { useEffect, useRef, useState } from "react";
import { useDevicePref } from "@/lib/device-prefs";

const IDLE_MS = 5 * 60_000;
const DOUBLE_TAP_MS = 350;

/** Frosts the whole screen after 5 minutes on the site without touching it. Double tap reveals. */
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
    const pause = () => window.clearTimeout(timer);
    // Only idle time spent on the site counts, so leaving stops the clock.
    const arm = () => {
      pause();
      if (!document.hidden) timer = window.setTimeout(() => setActive(true), IDLE_MS);
    };
    const onVisibility = () => (document.hidden ? pause() : arm());
    const events = ["pointerdown", "keydown", "scroll", "touchmove"] as const;
    events.forEach((e) => window.addEventListener(e, arm, { passive: true, capture: true }));
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", pause);
    window.addEventListener("focus", arm);
    arm();
    return () => {
      window.clearTimeout(timer);
      events.forEach((e) => window.removeEventListener(e, arm, { capture: true }));
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", pause);
      window.removeEventListener("focus", arm);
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
      className="fixed inset-0 z-[200] touch-none select-none bg-background/10 backdrop-blur-[6px]"
    />
  );
}
