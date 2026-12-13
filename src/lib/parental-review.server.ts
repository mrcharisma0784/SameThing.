/* eslint-disable @typescript-eslint/no-explicit-any -- new columns precede generated Supabase types. */
import { removeParentId } from "@/lib/parental-id.server";

export type ParentDecision = { error: string | null; warning: string | null };

/**
 * Applies a decision to a parent ID review. Today an administrator calls this; an automatic
 * checker can call the same function later without changing the rest of the flow.
 */
export async function decideParentReview(
  db: any,
  input: { userId: string; approve: boolean; reason?: string },
): Promise<ParentDecision> {
  const fail = (error: string): ParentDecision => ({ error, warning: null });

  if (input.approve) {
    const { data: row } = await db
      .from("parental_consents")
      .update({ status: "approved", decided_at: new Date().toISOString(), reject_reason: null })
      .eq("user_id", input.userId)
      .eq("status", "review")
      .select("gender")
      .maybeSingle();
    if (!row) return fail("This request was already decided.");
    const { error } = await db
      .from("profiles")
      .update({ gender: row.gender, demographics_completed_at: new Date().toISOString() })
      .eq("id", input.userId);
    if (error) {
      await db
        .from("parental_consents")
        .update({ status: "review", decided_at: null })
        .eq("user_id", input.userId);
      return fail("Could not activate the account.");
    }
    const removed = await removeParentId(input.userId);
    return {
      error: null,
      warning: removed ? null : "Approved, but delete the photo from Storage by hand.",
    };
  }

  if (!input.reason) return fail("Write a short reason for the child.");
  // Back to "pending" with the reason: the child sees it and can send a new photo.
  const { data: row } = await db
    .from("parental_consents")
    .update({ status: "pending", reject_reason: input.reason, submitted_at: null })
    .eq("user_id", input.userId)
    .eq("status", "review")
    .select("user_id")
    .maybeSingle();
  if (!row) return fail("This request was already decided.");
  const removed = await removeParentId(input.userId);
  return {
    error: null,
    warning: removed ? null : "Rejected, but delete the photo from Storage by hand.",
  };
}
