import { useCallback, useMemo, useSyncExternalStore } from "react";

const CHANGE_EVENT = "samething:comment-drafts-change";
const TTL_MS = 30 * 24 * 60 * 60 * 1000;
const memory = new Map<string, string>();

/** "root" is the main comment box; every other slot is the id of the comment being replied to. */
type Store = { anonymous: boolean; items: Record<string, { text: string; at: number }> };

function read(key: string): string {
  try {
    return window.localStorage.getItem(key) ?? memory.get(key) ?? "";
  } catch {
    return memory.get(key) ?? "";
  }
}

function parse(raw: string): Store {
  try {
    const value = JSON.parse(raw) as Partial<Store>;
    const items = Object.fromEntries(
      Object.entries(value.items ?? {}).filter(([, item]) => Date.now() - item.at < TTL_MS),
    );
    return { anonymous: Boolean(value.anonymous), items };
  } catch {
    return { anonymous: false, items: {} };
  }
}

function write(key: string, store: Store): void {
  const empty = !store.anonymous && Object.keys(store.items).length === 0;
  const raw = empty ? "" : JSON.stringify(store);
  memory.set(key, raw);
  try {
    if (empty) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, raw);
  } catch {
    // Storage full or unavailable: the draft lasts until the page is reloaded.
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

/** Unsent comments, kept only in this browser and separately for each account. */
export function useCommentDrafts(userId: string | undefined, target: string) {
  const key = userId ? `samething:comment-drafts:${userId}:${target}:v1` : "";
  const raw = useSyncExternalStore(
    subscribe,
    () => (key ? read(key) : ""),
    () => "",
  );
  const store = useMemo(() => parse(raw), [raw]);

  const setDraft = useCallback(
    (slot: string, text: string) => {
      if (!key) return;
      const next = parse(read(key));
      if (text) next.items[slot] = { text, at: Date.now() };
      else delete next.items[slot];
      write(key, next);
    },
    [key],
  );
  const setAnonymous = useCallback(
    (anonymous: boolean) => {
      if (key) write(key, { ...parse(read(key)), anonymous });
    },
    [key],
  );

  return {
    draft: (slot: string) => store.items[slot]?.text ?? "",
    setDraft,
    anonymous: store.anonymous,
    setAnonymous,
  };
}
