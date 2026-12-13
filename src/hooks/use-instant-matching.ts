import { useEffect } from "react";

const SHAKE_THRESHOLD = 15; // m/s², gravity excluded
const SHAKES_NEEDED = 3;
const WINDOW_MS = 1000;
const COOLDOWN_MS = 3000;

/** Instant matching: detects a phone shake. Matching itself is not built yet. */
export function useInstantMatching(onShake?: () => void) {
  useEffect(() => {
    let hits: number[] = [];
    let last = 0;
    const onMotion = (event: DeviceMotionEvent) => {
      const a = event.acceleration;
      if (!a || Math.hypot(a.x ?? 0, a.y ?? 0, a.z ?? 0) < SHAKE_THRESHOLD) return;
      const now = Date.now();
      if (now - last < COOLDOWN_MS || now - (hits.at(-1) ?? 0) < 100) return;
      hits = [...hits.filter((t) => now - t < WINDOW_MS), now];
      if (hits.length < SHAKES_NEEDED) return;
      hits = [];
      last = now;
      onShake?.();
    };
    window.addEventListener("devicemotion", onMotion);
    return () => window.removeEventListener("devicemotion", onMotion);
  }, [onShake]);
}
