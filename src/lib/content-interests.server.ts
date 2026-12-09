/* eslint-disable @typescript-eslint/no-explicit-any -- `content_interests` is added by a migration newer than the generated Supabase types. */
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export type InterestKind = "interested" | "not_interested";
export type InterestTargetType = "thing" | "quote" | "account" | "topic";

export const MAX_INTERESTS = 500;

type IdSets = {
  things: Set<string>;
  quotes: Set<string>;
  accounts: Set<string>;
  topics: Set<string>;
};

export type InterestContext = {
  notInterested: IdSets;
  interested: IdSets;
};

export type InterestTarget = {
  type: "thing" | "quote";
  id: string;
  authorId?: string | null;
  /** Anonymous posts are never matched by account, so a hidden author can't be inferred. */
  isAnonymous?: boolean | null;
  tags?: string[] | null;
};

function emptySets(): IdSets {
  return { things: new Set(), quotes: new Set(), accounts: new Set(), topics: new Set() };
}

export function normalizeTopic(tag: string) {
  return tag.trim().toLowerCase();
}

/** The viewer's own "Interested" / "Not interested" choices. Empty for signed-out viewers. */
export async function getInterestContext(viewerId: string | null): Promise<InterestContext> {
  const context: InterestContext = { notInterested: emptySets(), interested: emptySets() };
  if (!viewerId) return context;
  const { data, error } = await (supabaseAdmin as any)
    .from("content_interests")
    .select("kind, target_type, target_id")
    .eq("user_id", viewerId)
    .limit(MAX_INTERESTS);
  if (error) {
    // Preferences are a nicety: never break the feed because they could not be read.
    console.error("getInterestContext", error);
    return context;
  }
  for (const row of (data ?? []) as Array<{
    kind: InterestKind;
    target_type: InterestTargetType;
    target_id: string;
  }>) {
    const sets = row.kind === "not_interested" ? context.notInterested : context.interested;
    if (row.target_type === "thing") sets.things.add(row.target_id);
    else if (row.target_type === "quote") sets.quotes.add(row.target_id);
    else if (row.target_type === "account") sets.accounts.add(row.target_id);
    else if (row.target_type === "topic") sets.topics.add(normalizeTopic(row.target_id));
  }
  return context;
}

function matches(sets: IdSets, target: InterestTarget, postOnly: boolean) {
  if (target.type === "thing" ? sets.things.has(target.id) : sets.quotes.has(target.id)) {
    return true;
  }
  if (postOnly) return false;
  if (target.authorId && !target.isAnonymous && sets.accounts.has(target.authorId)) return true;
  if (
    target.type === "thing" &&
    (target.tags ?? []).some((t) => sets.topics.has(normalizeTopic(t)))
  ) {
    return true;
  }
  return false;
}

/**
 * True when the viewer said "not interested" in this post, its (public) author or one of its
 * topics. `postOnly` limits it to the post itself, e.g. for the Watching feed where an explicit
 * follow should win over an account or topic preference.
 */
export function isHiddenByInterest(
  context: InterestContext,
  target: InterestTarget,
  options: { postOnly?: boolean } = {},
) {
  return matches(context.notInterested, target, Boolean(options.postOnly));
}

/** Gentle ranking nudge for Trending: 1 when nothing matches. */
export function interestBoost(context: InterestContext, target: InterestTarget) {
  return matches(context.interested, target, false) ? 1.35 : 1;
}
