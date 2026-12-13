/* eslint-disable @typescript-eslint/no-explicit-any -- new bucket precedes generated Supabase types. */
export const PARENT_ID_BUCKET = "parent-ids";
export const parentIdPath = (userId: string) => `${userId}.jpg`;

/** Deletes the stored ID photo. Returns false if storage reported an error. */
export async function removeParentId(userId: string): Promise<boolean> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { error } = await (supabaseAdmin as any).storage
    .from(PARENT_ID_BUCKET)
    .remove([parentIdPath(userId)]);
  if (error) console.error("parent id removal failed", error);
  return !error;
}
