import { useEffect, useState } from "react";

const SHAKE_THRESHOLD = 15; // m/s², gravity excluded
const SHAKES_NEEDED = 3;
const WINDOW_MS = 1000;
const QUIET_MS = 1500;

/** True from the moment the phone is shaken until it has been still for a moment. */
export function useShaking(enabled: boolean) {
  const [shaking, setShaking] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    let hits: number[] = [];
    let active = false;
    let quiet = 0;
    const onMotion = (event: DeviceMotionEvent) => {
      const a = event.acceleration;
      if (!a || Math.hypot(a.x ?? 0, a.y ?? 0, a.z ?? 0) < SHAKE_THRESHOLD) return;
      const now = Date.now();
      if (!active) {
        if (now - (hits.at(-1) ?? 0) < 100) return;
        hits = [...hits.filter((t) => now - t < WINDOW_MS), now];
        if (hits.length < SHAKES_NEEDED) return;
        active = true;
        setShaking(true);
      }
      window.clearTimeout(quiet);
      quiet = window.setTimeout(() => {
        active = false;
        hits = [];
        setShaking(false);
      }, QUIET_MS);
    };
    window.addEventListener("devicemotion", onMotion);
    return () => {
      window.removeEventListener("devicemotion", onMotion);
      window.clearTimeout(quiet);
      setShaking(false);
    };
  }, [enabled]);

  return shaking;
}
