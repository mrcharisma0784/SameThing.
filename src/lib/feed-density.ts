// Feed layout: Standard (default), Comfortable or Compact.
// Saved on this device right away and, when signed in, on the profile so it follows you.
export type FeedDensity = "standard" | "comfortable" | "compact";

export const FEED_DENSITY_KEY = "samething:feed-density";
export const FEED_DENSITY_EVENT = "samething:feed-density-changed";

export function isFeedDensity(value: unknown): value is FeedDensity {
  return value === "standard" || value === "comfortable" || value === "compact";
}

export function readFeedDensity(): FeedDensity {
  try {
    const value = window.localStorage.getItem(FEED_DENSITY_KEY);
    return isFeedDensity(value) ? value : "standard";
  } catch {
    return "standard";
  }
}

export function applyFeedDensity(density: FeedDensity) {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.density = density;
}

export function writeFeedDensity(density: FeedDensity) {
  try {
    if (density === "standard") window.localStorage.removeItem(FEED_DENSITY_KEY);
    else window.localStorage.setItem(FEED_DENSITY_KEY, density);
  } catch {
    // Without storage the choice only lasts for this page view.
  }
  applyFeedDensity(density);
  window.dispatchEvent(new Event(FEED_DENSITY_EVENT));
}

/** Runs before paint so the feed never jumps between layouts. */
export const FEED_DENSITY_BOOT_SCRIPT = `(function(){try{var v=window.localStorage.getItem(${JSON.stringify(FEED_DENSITY_KEY)});document.documentElement.dataset.density=(v==='comfortable'||v==='compact')?v:'standard';}catch(e){}})();`;
