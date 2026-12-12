/* eslint-disable @typescript-eslint/no-explicit-any -- new table precedes generated Supabase types. */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ageFromBirthDate, MIN_AGE } from "@/lib/age";
import { getSiteUrl } from "@/lib/site-url";

const LINK_DAYS = 7;
const RESEND_WAIT_MS = 60_000;

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as any;
}

async function sha256(value: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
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
      status: "pending" | "approved" | "denied";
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
    if (current?.status === "denied") return fail("A parent or guardian declined this request.");
    if (current && Date.now() - new Date(current.sent_at).getTime() < RESEND_WAIT_MS)
      return fail("Please wait a minute before sending another email.");

    const apiKey = process.env.RESEND_API_KEY;
    const from = process.env.DATA_EXPORT_FROM_EMAIL;
    if (!apiKey || !from) return fail("Email delivery is not configured yet.");

    const token = `${crypto.randomUUID()}${crypto.randomUUID()}`;
    const { error } = await db.from("parental_consents").upsert({
      user_id: context.userId,
      parent_email: data.parent_email,
      gender: data.gender,
      token_hash: await sha256(token),
      status: "pending",
      sent_at: new Date().toISOString(),
      expires_at: new Date(Date.now() + LINK_DAYS * 86_400_000).toISOString(),
      decided_at: null,
    });
    if (error) return fail("Could not create the request.");

    const link = getSiteUrl(`/parent-consent?token=${token}`);
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: [data.parent_email],
        subject: "A child asks for your approval to join SameThing.",
        text: `Someone under ${MIN_AGE} (username: ${profile?.username ?? "not set"}) entered your email as their parent or guardian on SameThing.\n\nReview the request and approve or decline it:\n${link}\n\nThe link expires in ${LINK_DAYS} days. If you do not know this person, decline or ignore this email.`,
      }),
    });
    if (!response.ok) return fail("The email could not be sent. Please try again.");
    return { error: null as string | null };
  });

const TokenInput = z.object({ token: z.string().min(30).max(100), approve: z.boolean() });

/** Public: the emailed token is the credential. POST only, so link scanners cannot approve. */
export const respondParentalConsent = createServerFn({ method: "POST" })
  .inputValidator((i) => TokenInput.parse(i))
  .handler(async ({ data }) => {
    const db = await admin();
    const { data: row, error } = await db
      .from("parental_consents")
      .update({
        status: data.approve ? "approved" : "denied",
        decided_at: new Date().toISOString(),
      })
      .eq("token_hash", await sha256(data.token))
      .eq("status", "pending")
      .gt("expires_at", new Date().toISOString())
      .select("user_id, gender")
      .maybeSingle();
    if (error || !row) return { ok: false as const };
    if (data.approve) {
      const { error: profileError } = await db
        .from("profiles")
        .update({ gender: row.gender, demographics_completed_at: new Date().toISOString() })
        .eq("id", row.user_id);
      if (profileError) {
        await db
          .from("parental_consents")
          .update({ status: "pending", decided_at: null })
          .eq("user_id", row.user_id);
        return { ok: false as const };
      }
    }
    return { ok: true as const };
  });
