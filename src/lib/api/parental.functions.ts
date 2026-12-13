/* eslint-disable @typescript-eslint/no-explicit-any -- new table precedes generated Supabase types. */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ageFromBirthDate, MIN_AGE } from "@/lib/age";
import {
  LINK_DAYS,
  createParentToken,
  parentEmailConfigured,
  sendParentEmail,
  sha256,
} from "@/lib/api/parental.server";

const RESEND_WAIT_MS = 60_000;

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
      .select("status, parent_email, expires_at")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (error) throw new Error("Could not check parent approval.");
    return data as null | {
      status: "pending" | "review" | "approved" | "denied";
      parent_email: string;
      expires_at: string;
    };
  });

const RequestInput = z.object({
  parent_email: z.string().trim().toLowerCase().email().max(200),
  gender: z.string().min(1).max(24),
});

export const requestParentalConsent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => RequestInput.parse(i))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const fail = (error: string) => ({ error: error as string | null });
    const { data: profile } = await db
      .from("profiles")
      .select("birth_date, username")
      .eq("id", context.userId)
      .maybeSingle();
    const age = ageFromBirthDate(profile?.birth_date);
    if (age === null || age >= MIN_AGE) return fail("Parent approval is not needed.");

    const { data: auth } = await db.auth.admin.getUserById(context.userId);
    if (auth?.user?.email?.toLowerCase() === data.parent_email)
      return fail("Use your parent’s email address, not your own.");

    const { data: current } = await db
      .from("parental_consents")
      .select("status, sent_at")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (current?.status === "approved") return { error: null as string | null };
    if (current?.status === "review") return fail("The ID photo is being reviewed.");
    if (current?.status === "denied") return fail("A parent or guardian declined this request.");
    if (current && Date.now() - new Date(current.sent_at).getTime() < RESEND_WAIT_MS)
      return fail("Please wait a minute before sending another email.");

    if (!parentEmailConfigured()) return fail("Email delivery is not configured yet.");

    const { token, hash } = await createParentToken();
    const { error } = await db.from("parental_consents").upsert({
      user_id: context.userId,
      parent_email: data.parent_email,
      gender: data.gender,
      token_hash: hash,
      status: "pending",
      sent_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + LINK_DAYS * 86_400_000).toISOString(),
      decided_at: null,
      reject_reason: null,
      submitted_at: null,
    });
    if (error) return fail("Could not create the request.");

    const sent = await sendParentEmail(
      data.parent_email,
      "A child asks for your approval to join SameThing.",
      `Someone under ${MIN_AGE} (username: ${profile?.username ?? "not set"}) entered your email as their parent or guardian on SameThing.\n\nReview the request. To approve you will need a photo of your own ID card:`,
      token,
    );
    if (!sent) return fail("The email could not be sent. Please try again.");
    return { error: null as string | null };
  });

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
