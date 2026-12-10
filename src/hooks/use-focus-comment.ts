import { useEffect } from "react";

const FOCUS_CLASS = "comment-focus";
const MAX_ATTEMPTS = 40;

/**
 * Scrolls to the comment named by the URL hash (`#c-<commentId>`) and briefly highlights it.
 * Comments render as `<li id="c-<commentId>">`. Call with `ready` once the comments are loaded;
 * it also reacts to the hash changing while the page stays open.
 */
export function useFocusComment(ready: boolean, commentCount: number, onMissing?: () => void) {
  useEffect(() => {
    if (!ready || typeof window === "undefined") return;
    let frame = 0;
    let timer = 0;
    let cancelled = false;

    const focusFromHash = () => {
      const match = /^#(c-[\w-]+)$/.exec(window.location.hash);
      if (!match) return;
      const anchor = match[1];
      let attempts = 0;
      const attempt = () => {
        if (cancelled) return;
        const target = document.getElementById(anchor);
        if (!target) {
          if (++attempts < MAX_ATTEMPTS) frame = requestAnimationFrame(attempt);
          else onMissing?.();
          return;
        }
        target.scrollIntoView({ block: "center", behavior: "smooth" });
        const card = (target.firstElementChild as HTMLElement | null) ?? target;
        card.classList.remove(FOCUS_CLASS);
        void card.offsetWidth; // restart the animation when the same comment is opened again
        card.classList.add(FOCUS_CLASS);
        timer = window.setTimeout(() => card.classList.remove(FOCUS_CLASS), 2800);
      };
      frame = requestAnimationFrame(attempt);
    };

    focusFromHash();
    window.addEventListener("hashchange", focusFromHash);
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      window.removeEventListener("hashchange", focusFromHash);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- onMissing is intentionally not a trigger
  }, [ready, commentCount]);
}
