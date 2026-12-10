/**
 * Quiet hours: a daily window in which browser and app alerts stay silent. The window is
 * evaluated against the clock of the device doing the alerting, so it follows the device's
 * time zone automatically (including when the person travels).
 */
export type QuietHours = {
  enabled: boolean;
  /** Local time of day, "HH:MM" (24h). */
  start: string;
  end: string;
};

export const DEFAULT_QUIET_HOURS: QuietHours = { enabled: false, start: "22:00", end: "07:00" };

export const QUIET_HOURS_PRESETS: ReadonlyArray<{ label: string; start: string; end: string }> = [
  { label: "Evening", start: "22:00", end: "07:00" },
  { label: "Late", start: "23:30", end: "08:30" },
  { label: "Deep night", start: "00:00", end: "06:00" },
];

const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function parseMinutes(value: string): number | null {
  const match = TIME_PATTERN.exec(value);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

export function toTimeString(minutes: number): string {
  const safe = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(safe / 60)).padStart(2, "0")}:${String(safe % 60).padStart(2, "0")}`;
}

/** Accepts whatever came back from storage and returns a safe value, or null. */
export function normalizeQuietHours(value: unknown): QuietHours | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Partial<QuietHours>;
  const start =
    typeof raw.start === "string" && parseMinutes(raw.start) !== null ? raw.start : null;
  const end = typeof raw.end === "string" && parseMinutes(raw.end) !== null ? raw.end : null;
  if (!start || !end) return null;
  return { enabled: raw.enabled === true, start, end };
}

/** True when `date` (read in the device's time zone) falls inside an enabled quiet window. */
export function isQuietNow(quiet: QuietHours | null | undefined, date: Date = new Date()): boolean {
  if (!quiet?.enabled) return false;
  const start = parseMinutes(quiet.start);
  const end = parseMinutes(quiet.end);
  if (start === null || end === null || start === end) return false;
  const now = date.getHours() * 60 + date.getMinutes();
  // A window like 22:00 to 07:00 crosses midnight.
  return start < end ? now >= start && now < end : now >= start || now < end;
}

/** Length of the window in minutes (0 when start and end are the same). */
export function quietDuration(quiet: Pick<QuietHours, "start" | "end">): number {
  const start = parseMinutes(quiet.start);
  const end = parseMinutes(quiet.end);
  if (start === null || end === null || start === end) return 0;
  return end > start ? end - start : 1440 - start + end;
}

export function deviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "your device's time zone";
  } catch {
    return "your device's time zone";
  }
}

export function formatClock(value: string): string {
  const minutes = parseMinutes(value);
  if (minutes === null) return value;
  const date = new Date(2000, 0, 1, Math.floor(minutes / 60), minutes % 60);
  return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}
