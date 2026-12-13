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

/** Returns the private ID photo only while its consent record remains under review. */
export async function getParentIdIfReviewing(
  db: any,
  userId: string,
): Promise<{ image: string | null }> {
  const isReviewing = async () => {
    const { data, error } = await db
      .from("parental_consents")
      .select("user_id")
      .eq("user_id", userId)
      .eq("status", "review")
      .maybeSingle();
    return !error && Boolean(data);
  };

  if (!(await isReviewing())) return { image: null };
  const file = await db.storage.from(PARENT_ID_BUCKET).download(parentIdPath(userId));
  if (file.error || !file.data) return { image: null };
  const base64 = Buffer.from(await file.data.arrayBuffer()).toString("base64");
  if (!(await isReviewing())) return { image: null };
  return { image: `data:image/jpeg;base64,${base64}` };
}
