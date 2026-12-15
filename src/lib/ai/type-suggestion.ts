export type SuggestedThingType = "confession" | "question";

/** Accept only the two user-facing draft labels; all other model output means no suggestion. */
export function parseSuggestedThingType(value: unknown): SuggestedThingType | null {
  return value === "confession" || value === "question" ? value : null;
}
