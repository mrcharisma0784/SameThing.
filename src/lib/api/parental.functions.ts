/* eslint-disable @typescript-eslint/no-explicit-any -- new table precedes generated Supabase types. */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ageFromBirthDate, MIN_AGE } from "@/lib/age";
import { LINK_DAYS, sha256 } from "@/lib/api/parental.server";

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as any;
}

export const getParentalConsent = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await admin();
    const { data, error } = await db
      .from("parental_consents")
      .select("status, reject_reason")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (error) throw new Error("Could not check parent approval.");
    return data as null | {
      status: "pending" | "review" | "approved" | "denied";
      reject_reason: string | null;
    };
  });

const ChildSubmitInput = z.object({
  gender: z.string().min(1).max(24),
  /** JPEG, base64 without the data: prefix. */
  image: z.string().min(1000).max(4_000_000),
  declared: z.literal(true),
});

/** The child sends a photo of a parent or guardian's ID card; an administrator reviews it. */
export const submitParentalId = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => ChildSubmitInput.parse(i))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const fail = (error: string) => ({ error: error as string | null });
    const { data: profile } = await db
      .from("profiles")
      .select("birth_date")
      .eq("id", context.userId)
      .maybeSingle();
    const age = ageFromBirthDate(profile?.birth_date);
    if (age === null || age >= MIN_AGE) return fail("Parent approval is not needed.");

    const { data: current } = await db
      .from("parental_consents")
      .select("status")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (current?.status === "approved") return { error: null as string | null };
    if (current?.status === "review") return fail("The ID photo is being reviewed.");
    if (current?.status === "denied") return fail("This request was declined.");

    const bytes = Buffer.from(data.image, "base64");
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes.length > 3_000_000)
      return fail("The photo could not be read. Please take it again.");

    const { PARENT_ID_BUCKET, parentIdPath, removeParentId } =
      await import("@/lib/parental-id.server");
    const upload = await db.storage
      .from(PARENT_ID_BUCKET)
      .upload(parentIdPath(context.userId), bytes, { contentType: "image/jpeg", upsert: true });
    if (upload.error) return fail("The photo could not be saved. Please try again.");

    const now = new Date();
    const { error } = await db.from("parental_consents").upsert({
      user_id: context.userId,
      parent_email: null,
      gender: data.gender,
      token_hash: null,
      status: "review",
      sent_at: now.toISOString(),
      expires_at: new Date(now.getTime() + LINK_DAYS * 86_400_000).toISOString(),
      submitted_at: now.toISOString(),
      decided_at: null,
      reject_reason: null,
    });
    if (error) {
      await removeParentId(context.userId);
      return fail("Could not send the photo. Please try again.");
    }
    return { error: null as string | null };
  });

// Legacy handlers retained for unexpired parent approval links.
const DeclineInput = z.object({ token: z.string().min(30).max(100) });
const SubmitInput = DeclineInput.extend({
  /** JPEG, base64 without the data: prefix. */
  image: z.string().min(1000).max(4_000_000),
  declared: z.literal(true),
});

/** Public: the emailed token is the credential. POST only, so link scanners cannot act. */
export const declineParentalConsent = createServerFn({ method: "POST" })
  .inputValidator((i) => DeclineInput.parse(i))
  .handler(async ({ data }) => {
    const db = await admin();
    const { data: row, error } = await db
      .from("parental_consents")
      .update({ status: "denied", decided_at: new Date().toISOString() })
      .eq("token_hash", await sha256(data.token))
      .eq("status", "pending")
      .gt("expires_at", new Date().toISOString())
      .select("user_id")
      .maybeSingle();
    return { ok: !error && Boolean(row) };
  });

export const submitParentId = createServerFn({ method: "POST" })
  .inputValidator((i) => SubmitInput.parse(i))
  .handler(async ({ data }) => {
    const db = await admin();
    const bad = (reason: "link" | "photo") => ({ ok: false as const, reason });
    const bytes = Buffer.from(data.image, "base64");
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes.length > 3_000_000) return bad("photo");

    const hash = await sha256(data.token);
    const { data: row } = await db
      .from("parental_consents")
      .select("user_id")
      .eq("token_hash", hash)
      .eq("status", "pending")
      .gt("expires_at", new Date().toISOString())
      .maybeSingle();
    if (!row) return bad("link");

    const { PARENT_ID_BUCKET, parentIdPath, removeParentId } =
      await import("@/lib/parental-id.server");
    const upload = await db.storage
      .from(PARENT_ID_BUCKET)
      .upload(parentIdPath(row.user_id), bytes, { contentType: "image/jpeg", upsert: true });
    if (upload.error) return bad("photo");

    const { data: updated } = await db
      .from("parental_consents")
      .update({ status: "review", submitted_at: new Date().toISOString(), reject_reason: null })
      .eq("token_hash", hash)
      .eq("status", "pending")
      .select("user_id")
      .maybeSingle();
    if (!updated) {
      // Declined or replaced while uploading. Keep nothing, unless a twin request got in first.
      const { data: now } = await db
        .from("parental_consents")
        .select("status")
        .eq("user_id", row.user_id)
        .maybeSingle();
      if (now?.status !== "review") await removeParentId(row.user_id);
      return bad("link");
    }
    return { ok: true as const };
  });
