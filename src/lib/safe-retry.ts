// Helpers for actions where a dropped connection leaves the outcome unknown
// (post a Thing, cast a vote). The server answers with a normal result object for
// every business outcome; a *thrown* error means we never saw the answer.

export const REQUEST_TIMEOUT_MS = 20_000;

/** The server answered and said no. Retrying with the same input will not help. */
export class DefinitiveError extends Error {}

/** No answer arrived in time. The server may or may not have applied the action. */
export class RequestTimeoutError extends Error {
  constructor() {
    super("The connection timed out.");
  }
}

export function withTimeout<T>(promise: Promise<T>, ms = REQUEST_TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new RequestTimeoutError()), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

/**
 * True when we cannot tell whether the server applied the action: network failure,
 * timeout, or any thrown transport error. Answers that came back as a result
 * (DefinitiveError) and auth failures are definite.
 */
export function isUnknownOutcome(error: unknown): boolean {
  if (error instanceof DefinitiveError) return false;
  if (error instanceof Error && /^unauthorized/i.test(error.message)) return false;
  return true;
}

export function newRequestId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  // RFC 4122 v4 fallback for older WebViews.
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export type PendingRequest = { id: string; signature: string };

/** Keeps the request id of an unconfirmed attempt so a retry (even after a reload) reuses it. */
export const pendingRequestStore = {
  read(key: string): PendingRequest | null {
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<PendingRequest>;
      return typeof parsed.id === "string" && typeof parsed.signature === "string"
        ? { id: parsed.id, signature: parsed.signature }
        : null;
    } catch {
      return null;
    }
  },
  write(key: string, value: PendingRequest) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // The in-memory copy still protects against double taps on this screen.
    }
  },
  clear(key: string) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Nothing to clear if storage is unavailable.
    }
  },
};
