import { useLayoutEffect, useState, type RefObject } from "react";

export type MenuPlacement = {
  /** Which side of the trigger the panel opens on (drives the transform origin). */
  side: "bottom" | "top";
  /**
   * Vertical position of the panel's top edge in px, relative to the top of the anchor.
   * Undefined until measured; the panel then falls back to its CSS position.
   */
  top: number | undefined;
  /** Height the panel may use without leaving the visible area; it scrolls inside beyond this. */
  maxHeight: number | undefined;
  /** Horizontal nudge in px (positive moves right) that keeps the panel inside the viewport. */
  shiftX: number;
};

const INITIAL: MenuPlacement = { side: "bottom", top: undefined, maxHeight: undefined, shiftX: 0 };
const EDGE_MARGIN = 8;
const GAP = 4;

function visibleRect(el: Element | null): DOMRect | null {
  if (!el || el.getClientRects().length === 0) return null;
  return el.getBoundingClientRect();
}

/** Visible viewport area minus the sticky header and the fixed bottom navigation. */
export function usableViewport() {
  const viewport = window.visualViewport;
  const vw = viewport?.width ?? window.innerWidth;
  const vh = viewport?.height ?? window.innerHeight;
  const header = visibleRect(document.querySelector("header.sticky"));
  const nav = visibleRect(document.querySelector("nav.fixed.bottom-0"));
  const top = (header ? Math.max(0, header.bottom) : 0) + EDGE_MARGIN;
  const bottom = vh - (nav ? Math.max(0, vh - nav.top) : 0) - EDGE_MARGIN;
  return { vw, top, bottom, height: Math.max(0, bottom - top) };
}

/**
 * Places a menu panel so that all of it is visible whenever the screen allows:
 *  1. open below the trigger when it fits;
 *  2. otherwise flip above the trigger when it fits there;
 *  3. otherwise slide it along the free area (it may overlap the trigger);
 *  4. only when the panel is taller than the whole free area is it capped and scrolled.
 * It also nudges the panel sideways to stay inside the viewport. Space taken by the sticky
 * header and the fixed bottom navigation is excluded, and the position is re-measured when
 * the panel's content changes (for example while data loads) or the page scrolls or resizes.
 *
 * `anchorRef` is the element the panel is attached to (right-aligned); the panel must be
 * `position: absolute` inside it. Apply the result with `style={{ top, maxHeight, right }}`
 * (see `menuPlacementStyle`). Pass anything that changes the panel's content in `deps`.
 */
export function useMenuPlacement(
  open: boolean,
  anchorRef: RefObject<HTMLElement | null>,
  panelRef: RefObject<HTMLElement | null>,
  deps: ReadonlyArray<unknown> = [],
): MenuPlacement {
  const [placement, setPlacement] = useState<MenuPlacement>(INITIAL);

  useLayoutEffect(() => {
    if (!open) return;
    let frame = 0;

    const measure = () => {
      frame = 0;
      const anchor = anchorRef.current;
      const panel = panelRef.current;
      if (!anchor || !panel) return;

      const a = anchor.getBoundingClientRect();
      const area = usableViewport();

      // Natural height without the current cap, so growth and shrinkage are both noticed.
      const natural = panel.scrollHeight + 2; // content + border
      const height = Math.min(natural, area.height);

      let side: MenuPlacement["side"] = "bottom";
      let top = a.bottom + GAP;
      if (top + height > area.bottom) {
        const above = a.top - GAP - height;
        if (above >= area.top) {
          side = "top";
          top = above;
        } else {
          top = Math.max(area.top, area.bottom - height);
        }
      }

      const width = panel.offsetWidth;
      const left = a.right - width;
      let shiftX = 0;
      if (left < EDGE_MARGIN) shiftX = EDGE_MARGIN - left;
      else if (a.right > area.vw - EDGE_MARGIN) shiftX = area.vw - EDGE_MARGIN - a.right;

      const next: MenuPlacement = {
        side,
        top: Math.round(top - a.top),
        maxHeight: Math.floor(area.height),
        shiftX: Math.round(shiftX),
      };
      setPlacement((current) =>
        current.side === next.side &&
        current.top === next.top &&
        current.maxHeight === next.maxHeight &&
        current.shiftX === next.shiftX
          ? current
          : next,
      );
    };

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };

    measure();
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", schedule, { capture: true, passive: true });
    window.visualViewport?.addEventListener("resize", schedule);
    window.visualViewport?.addEventListener("scroll", schedule);

    const panel = panelRef.current;
    const mutations =
      typeof MutationObserver !== "undefined" ? new MutationObserver(schedule) : null;
    if (panel && mutations) {
      mutations.observe(panel, { childList: true, subtree: true, characterData: true });
    }
    const resizes = typeof ResizeObserver !== "undefined" ? new ResizeObserver(schedule) : null;
    if (panel && resizes) resizes.observe(panel);

    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule, { capture: true });
      window.visualViewport?.removeEventListener("resize", schedule);
      window.visualViewport?.removeEventListener("scroll", schedule);
      mutations?.disconnect();
      resizes?.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refs are stable; deps carry content changes
  }, [open, anchorRef, panelRef, ...deps]);

  return placement;
}

/** Inline style that applies a placement to an absolutely positioned panel. */
export function menuPlacementStyle(placement: MenuPlacement) {
  return {
    top: placement.top,
    maxHeight: placement.maxHeight,
    right: placement.shiftX ? -placement.shiftX : undefined,
  };
}

/**
 * Clamps a fixed-position panel (for example one rendered in a portal) into the visible
 * area. `anchor` is the trigger's viewport rect; the result is the panel's `top`/`right`/
 * `maxHeight` in px, measured against the panel's real size.
 */
export function placeFixedPanel(
  anchor: { top: number; bottom: number; right: number },
  panel: HTMLElement,
) {
  const area = usableViewport();
  const natural = panel.scrollHeight + 2;
  const height = Math.min(natural, area.height);
  let top = anchor.bottom + GAP;
  if (top + height > area.bottom) {
    const above = anchor.top - GAP - height;
    top = above >= area.top ? above : Math.max(area.top, area.bottom - height);
  }
  const width = panel.offsetWidth;
  let right = area.vw - anchor.right;
  right = Math.min(
    Math.max(EDGE_MARGIN, right),
    Math.max(EDGE_MARGIN, area.vw - EDGE_MARGIN - width),
  );
  return { top: Math.round(top), right: Math.round(right), maxHeight: Math.floor(area.height) };
}
