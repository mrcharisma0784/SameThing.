/**
 * Turns backend failures into messages that are safe to show people.
 *
 * - Known failure kinds (constraint violations, permissions, timeouts, rate limits, lost
 *   connections, invalid input) become short plain-language messages.
 * - Anything unexpected becomes a generic message plus a short reference code. The full
 *   error is logged next to that code, so support can find it, and never reaches the user.
 */

/** An error whose message was written for people and is safe to show as-is. */
export class UserFacingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserFacingError";
  }
}

const REF_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"; // no 0/O/1/I/L
export const ERROR_REF_PATTERN = /\bST-[2-9A-HJKMNP-Z]{6}\b/;

export function newErrorRef(): string {
  const bytes = new Uint8Array(6);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  let ref = "ST-";
  for (const byte of bytes) ref += REF_ALPHABET[byte % REF_ALPHABET.length];
  return ref;
}

export function unexpectedErrorMessage(ref: string): string {
  return `Something went wrong on our end. Please try again. If it keeps happening, mention code ${ref}.`;
}

type ErrorLike = { code?: unknown; message?: unknown; name?: unknown; issues?: unknown };

function asErrorLike(error: unknown): ErrorLike {
  return error && typeof error === "object" ? (error as ErrorLike) : {};
}

const SESSION_MESSAGE = "Your session has expired. Please sign in again.";
const CONNECTION_MESSAGE = "We couldn't reach the server. Check your connection and try again.";
const INVALID_INPUT_MESSAGE = "Some of that input isn't valid. Please check it and try again.";

/** A plain-language message for failures we recognise, or null when the failure is unexpected. */
export function knownErrorMessage(error: unknown): string | null {
  if (error instanceof UserFacingError) return error.message;
  const { code, message, name, issues } = asErrorLike(error);
  const text = typeof message === "string" ? message : "";
  const sqlState = typeof code === "string" ? code : "";

  if (name === "ZodError" || Array.isArray(issues)) return INVALID_INPUT_MESSAGE;

  switch (sqlState) {
    case "23505":
      return "That already exists.";
    case "23503":
      return "That item is no longer available.";
    case "23502":
    case "23514":
    case "22P02":
    case "22001":
    case "22003":
    case "22007":
    case "22008":
      return INVALID_INPUT_MESSAGE;
    case "42501":
      return "You don't have permission to do that.";
    case "PGRST116":
      return "We couldn't find that.";
    case "PGRST301":
    case "PGRST303":
      return SESSION_MESSAGE;
    case "57014":
      return "That took too long. Please try again.";
    case "40001":
    case "40P01":
      return "That clashed with another change. Please try again.";
    default:
      break;
  }
  if (sqlState.startsWith("08") || sqlState.startsWith("53") || sqlState.startsWith("57P")) {
    return "We're a little busy right now. Please try again in a moment.";
  }

  if (/^unauthorized|jwt|token (is )?expired|invalid token/i.test(text)) return SESSION_MESSAGE;

  // Server code often re-throws `new Error(dbError.message)`, which drops the SQLSTATE code,
  // so the common database failures are also recognised by their message.
  if (/duplicate key value|violates unique constraint/i.test(text)) return "That already exists.";
  if (/violates foreign key constraint/i.test(text)) return "That item is no longer available.";
  if (
    /violates (not-null|check) constraint|invalid input syntax|value too long|out of range/i.test(
      text,
    )
  ) {
    return INVALID_INPUT_MESSAGE;
  }
  if (/permission denied|row-level security|not allowed to/i.test(text)) {
    return "You don't have permission to do that.";
  }
  if (/statement timeout|canceling statement|deadline exceeded/i.test(text)) {
    return "That took too long. Please try again.";
  }
  if (/could not serialize access|deadlock detected/i.test(text)) {
    return "That clashed with another change. Please try again.";
  }
  if (
    /too many connections|remaining connection slots|connection (terminated|refused|reset)/i.test(
      text,
    )
  ) {
    return "We're a little busy right now. Please try again in a moment.";
  }
  if (/rate limit|too many requests/i.test(text)) {
    return "You're going a little fast. Please wait a moment and try again.";
  }
  if (
    /failed to fetch|fetch failed|networkerror|network request failed|econnreset|econnrefused|etimedout|socket hang up|timed? ?out/i.test(
      text,
    )
  ) {
    return CONNECTION_MESSAGE;
  }
  return null;
}

/**
 * Message to show for any error. Unexpected errors are logged in full together with a
 * fresh reference code, and only the generic text plus that code is returned.
 */
export function describeError(
  error: unknown,
  context?: string,
): { message: string; ref: string | null } {
  const known = knownErrorMessage(error);
  if (known) return { message: known, ref: null };

  // Already sanitised upstream (for example by the server function middleware).
  const text = error instanceof Error ? error.message : "";
  const existing = text.match(ERROR_REF_PATTERN);
  if (existing) return { message: text, ref: existing[0] };

  const ref = newErrorRef();
  console.error(`[${ref}]${context ? ` ${context}` : ""}`, error);
  return { message: unexpectedErrorMessage(ref), ref };
}

export function userErrorMessage(error: unknown, context?: string): string {
  return describeError(error, context).message;
}

/**
 * For errors that crossed the server-function boundary. The server has already replaced
 * anything unexpected with a plain message plus a reference code, so its text is safe to
 * show; only the session-expired markers (which the client still needs to parse) are
 * translated here.
 */
export function serverErrorMessage(error: unknown, fallback: string): string {
  const known = knownErrorMessage(error);
  if (known) return known;
  if (error instanceof Error) {
    const text = error.message.trim();
    if (text && !/^(ACCOUNT_SUSPENDED|ACCOUNT_PAUSED):/.test(text)) return text;
  }
  return fallback;
}

/**
 * For errors that come straight from the Supabase auth client in the browser (sign in,
 * sign up, change email or password). Known failures get a plain message; anything else is
 * logged with a reference code and shown as the generic message plus that code.
 */
export function authErrorMessage(error: unknown, context = "auth"): string {
  const { code, message } = asErrorLike(error);
  const authCode = typeof code === "string" ? code : "";
  const text = typeof message === "string" ? message : "";

  if (authCode === "invalid_credentials" || /invalid login credentials/i.test(text)) {
    return "That email or password isn't right. Please try again.";
  }
  if (authCode === "email_not_confirmed" || /email not confirmed/i.test(text)) {
    return "Please confirm your email first. Check your inbox for the link.";
  }
  if (
    authCode === "user_already_exists" ||
    authCode === "email_exists" ||
    /already (been )?registered/i.test(text)
  ) {
    return "An account with this email already exists. Try signing in instead.";
  }
  if (authCode === "weak_password" || /password (should|must) be|weak password/i.test(text)) {
    return "Choose a stronger password (at least 8 characters, hard to guess).";
  }
  if (
    authCode === "same_password" ||
    /different from the old password|same as the old password/i.test(text)
  ) {
    return "Your new password must be different from the current one.";
  }
  if (
    authCode === "validation_failed" ||
    authCode === "email_address_invalid" ||
    /unable to validate email|invalid (format|email)|email address .* is invalid/i.test(text)
  ) {
    return "That email address doesn't look valid.";
  }
  if (
    authCode === "over_request_rate_limit" ||
    authCode === "over_email_send_rate_limit" ||
    /after \d+ seconds|email rate limit/i.test(text)
  ) {
    return "You're going a little fast. Please wait a moment and try again.";
  }
  if (authCode === "signup_disabled" || /signups? (not allowed|disabled)/i.test(text)) {
    return "Sign-ups are paused right now. Please try again later.";
  }
  if (authCode === "session_expired" || authCode === "refresh_token_not_found")
    return SESSION_MESSAGE;
  return describeError(error, context).message;
}
