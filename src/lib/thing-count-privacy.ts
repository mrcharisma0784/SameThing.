type CountFields = {
  hide_likes?: boolean | null;
  hide_votes?: boolean | null;
  is_mine?: boolean | null;
  like_count?: number | null;
  same_count?: number | null;
  nah_count?: number | null;
  total_votes?: number | null;
  similarity_score?: number | null;
};

type CountKeys = "like_count" | "same_count" | "nah_count" | "total_votes";

type MaskedThingCounts<T extends CountFields> = Omit<T, CountKeys | "similarity_score"> & {
  [K in keyof T & CountKeys]: T[K] | null;
} & { similarity_score?: T["similarity_score"] | null };

/** Redact flagged counts and derived vote metrics before serializing to a non-owner. */
export function maskHiddenThingCounts<T extends CountFields>(thing: T): MaskedThingCounts<T> {
  if (thing.is_mine) return thing as MaskedThingCounts<T>;

  const masked = { ...thing };
  if (thing.hide_likes) masked.like_count = null;
  if (thing.hide_votes) {
    masked.same_count = null;
    masked.nah_count = null;
    masked.total_votes = null;
    masked.similarity_score = null;
  }
  return masked as MaskedThingCounts<T>;
}
