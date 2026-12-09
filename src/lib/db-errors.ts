type DatabaseError = {
  code?: unknown;
  message?: unknown;
  details?: unknown;
  hint?: unknown;
};

/** A compatibility fallback is safe only for the exact optional column that is absent. */
export function isMissingPostgresColumn(error: unknown, column: string): boolean {
  if (!error || typeof error !== "object" || !/^[a-z_][a-z0-9_]*$/i.test(column)) return false;
  const candidate = error as DatabaseError;
  if (candidate.code !== "42703") return false;
  const message = [candidate.message, candidate.details, candidate.hint]
    .filter((value): value is string => typeof value === "string")
    .join(" ");
  const escaped = column.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9_])${escaped}([^a-z0-9_]|$)`, "i").test(message);
}
