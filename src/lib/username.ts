/** Usernames: letters, numbers, "_" and "." (dots only between characters), 2–24 long. */
export const USERNAME_MIN = 2;
export const USERNAME_MAX = 24;

/** Unanchored body, e.g. for finding @mentions inside text (no leading/trailing/double dots). */
export const USERNAME_BODY = "[a-z0-9_]+(?:\\.[a-z0-9_]+)*";

/** Full validation of a finished username. */
export const USERNAME_REGEX = new RegExp(
  `^(?=.{${USERNAME_MIN},${USERNAME_MAX}}$)${USERNAME_BODY}$`,
);

export const USERNAME_HINT = "letters, numbers, underscores and dots";

/** Live input cleanup: lowercase, drop invalid characters, no leading or double dots. */
export function sanitizeUsernameInput(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9_.]/g, "")
    .replace(/^\.+/, "")
    .replace(/\.{2,}/g, ".")
    .slice(0, USERNAME_MAX);
}

/** Extract unique lowercase @usernames from free text. */
export function extractUsernames(text: string): string[] {
  const re = new RegExp(`@(${USERNAME_BODY})`, "gi");
  const out = new Set<string>();
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const u = m[1].toLowerCase();
    if (u.length >= USERNAME_MIN && u.length <= USERNAME_MAX) out.add(u);
  }
  return Array.from(out);
}
