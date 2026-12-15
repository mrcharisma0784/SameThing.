/**
 * Where to send someone after they sign in.
 *
 * Only a short allow-list of in-app paths is accepted, so `?next=` can never be
 * used as an open redirect (no external URLs, no protocol-relative paths).
 */
const ALLOWED_NEXT: RegExp[] = [
  /^\/$/,
  /^\/search$/,
  /^\/api-dashboard$/,
  /^\/research-api$/,
  /^\/thing\/[A-Za-z0-9-]{1,64}$/,
  /^\/quote\/[A-Za-z0-9-]{1,64}$/,
];

const PENDING_KEY = "samething:post-auth-next";
const PENDING_TTL_MS = 30 * 60 * 1000;

export function safeNextPath(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const path = value.trim();
  if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\")) return undefined;
  return ALLOWED_NEXT.some((pattern) => pattern.test(path)) ? path : undefined;
}

/** Search params for `/auth` that bring the person back to `path` afterwards. */
export function authSearchFor(path: string): { next?: string } {
  const next = safeNextPath(path);
  return next && next !== "/" ? { next } : {};
}

/** Same as `authSearchFor`, but opens the Join (sign-up) side of `/auth`. For logged-out visitors on public pages. */
export function joinSearchFor(path?: string): { mode: "signup"; next?: string } {
  return { mode: "signup", ...(path ? authSearchFor(path) : {}) };
}

/**
 * Some sign-in methods (email confirmation, Google) leave the app and come back to a
 * URL the auth provider chooses. Remember the target so we can still finish the trip.
 */
export function rememberPostAuthPath(path: string | undefined) {
  if (typeof window === "undefined") return;
  try {
    if (!path || path === "/") {
      window.localStorage.removeItem(PENDING_KEY);
      return;
    }
    window.localStorage.setItem(PENDING_KEY, JSON.stringify({ path, at: Date.now() }));
  } catch {
    // Storage can be unavailable (private mode); the `next` URL param still works.
  }
}

export function takePostAuthPath(): string | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const raw = window.localStorage.getItem(PENDING_KEY);
    if (!raw) return undefined;
    window.localStorage.removeItem(PENDING_KEY);
    const parsed = JSON.parse(raw) as { path?: unknown; at?: unknown };
    if (typeof parsed.at !== "number" || Date.now() - parsed.at > PENDING_TTL_MS) return undefined;
    return safeNextPath(parsed.path);
  } catch {
    return undefined;
  }
}

export function peekPostAuthPath(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return Boolean(window.localStorage.getItem(PENDING_KEY));
  } catch {
    return false;
  }
}
