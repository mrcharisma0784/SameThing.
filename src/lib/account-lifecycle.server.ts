/* eslint-disable @typescript-eslint/no-explicit-any -- lifecycle tables are added by the account migration and may precede generated types. */
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { isMissingPostgresColumn } from "@/lib/db-errors";
import { UserFacingError, userErrorMessage } from "@/lib/user-errors";

import { ALL_DATA_EXPORT_CATEGORIES } from "@/lib/data-export-categories";

export const ACCOUNT_DELETION_DAYS = 30;
export const EXPORT_COOLDOWN_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

function isoAfterDays(days: number) {
  return new Date(Date.now() + days * DAY_MS).toISOString();
}

export function daysRemaining(value: string | null | undefined) {
  if (!value) return 0;
  return Math.max(0, Math.ceil((new Date(value).getTime() - Date.now()) / DAY_MS));
}

export async function requestDeletion(userId: string) {
  const db = supabaseAdmin as any;
  const now = new Date();
  const { data: profile, error: profileError } = await db
    .from("profiles")
    .select("deletion_scheduled_for, deletion_cancelled_until")
    .eq("id", userId)
    .maybeSingle();
  if (profileError) throw new Error(profileError.message);
  if (profile?.deletion_scheduled_for) {
    return { ok: false as const, error: "This account is already scheduled for deletion." };
  }
  if (
    profile?.deletion_cancelled_until &&
    new Date(profile.deletion_cancelled_until).getTime() > now.getTime()
  ) {
    const days = daysRemaining(profile.deletion_cancelled_until);
    return {
      ok: false as const,
      error: `Deletion cannot be requested for another ${days} day${days === 1 ? "" : "s"}.`,
    };
  }
  const scheduledFor = isoAfterDays(ACCOUNT_DELETION_DAYS);
  const { data: request, error } = await db
    .from("account_data_requests")
    .insert({
      user_id: userId,
      request_type: "deletion",
      status: "scheduled",
      scheduled_for: scheduledFor,
      requested_at: now.toISOString(),
    })
    .select("id, request_type, status, requested_at, scheduled_for")
    .single();
  if (error) return { ok: false as const, error: userErrorMessage(error) };
  const { error: updateError } = await db
    .from("profiles")
    .update({ deletion_scheduled_for: scheduledFor })
    .eq("id", userId);
  if (updateError) return { ok: false as const, error: userErrorMessage(updateError) };
  return { ok: true as const, request };
}

export async function cancelDeletion(userId: string) {
  const db = supabaseAdmin as any;
  const cooldownUntil = isoAfterDays(EXPORT_COOLDOWN_DAYS);
  const { error: profileError } = await db
    .from("profiles")
    .update({ deletion_scheduled_for: null, deletion_cancelled_until: cooldownUntil })
    .eq("id", userId);
  if (profileError) return { ok: false as const, error: userErrorMessage(profileError) };
  const { error } = await db
    .from("account_data_requests")
    .update({
      status: "cancelled",
      handled_at: new Date().toISOString(),
      admin_note: "Cancelled by user.",
    })
    .eq("user_id", userId)
    .eq("request_type", "deletion")
    .in("status", ["pending", "scheduled", "in_progress"]);
  if (error) return { ok: false as const, error: userErrorMessage(error) };
  return { ok: true as const, cooldownUntil };
}

async function readRows(db: any, table: string, column: string, userId: string) {
  const { data, error } = await db.from(table).select("*").eq(column, userId).limit(5000);
  if (error) {
    console.warn(`account export skipped ${table}: ${error.message}`);
    return [];
  }
  return data ?? [];
}

async function buildExport(userId: string, categories?: string[] | null) {
  const db = supabaseAdmin as any;
  const wanted = new Set<string>(
    categories && categories.length > 0 ? categories : ALL_DATA_EXPORT_CATEGORIES,
  );
  const empty = Promise.resolve([] as unknown[]);
  const pick = (id: string, load: () => Promise<unknown[]>) => (wanted.has(id) ? load() : empty);
  const { data: authData } = wanted.has("profile")
    ? await db.auth.admin.getUserById(userId)
    : { data: null };
  const [profile, things, quotes, comments, votes, followsOut, followsIn, feedback, mentions] =
    await Promise.all([
      pick("profile", () => readRows(db, "profiles", "id", userId)),
      pick("things", () => readRows(db, "things", "user_id", userId)),
      pick("quotes", () => readRows(db, "quotes", "user_id", userId)),
      pick("comments", () => readRows(db, "comments", "user_id", userId)),
      pick("votes", () => readRows(db, "votes", "user_id", userId)),
      pick("connections", () => readRows(db, "follows", "follower_id", userId)),
      pick("connections", () => readRows(db, "follows", "following_id", userId)),
      pick("feedback", () => readRows(db, "feedback", "user_id", userId)),
      pick("mentions", () => readRows(db, "mentions", "author_user_id", userId)),
    ]);
  const data: Record<string, unknown> = {};
  if (wanted.has("profile")) data.profile = profile;
  if (wanted.has("things")) data.things = things;
  if (wanted.has("quotes")) data.quotes = quotes;
  if (wanted.has("comments")) data.comments = comments;
  if (wanted.has("votes")) data.votes = votes;
  if (wanted.has("connections")) {
    data.follows_out = followsOut;
    data.follows_in = followsIn;
  }
  if (wanted.has("feedback")) data.feedback = feedback;
  if (wanted.has("mentions")) data.mentions = mentions;
  return {
    exported_at: new Date().toISOString(),
    included: Array.from(wanted),
    account: wanted.has("profile")
      ? { id: userId, email: authData?.user?.email ?? null }
      : { id: userId },
    data,
  };
}

async function sendExportEmail(to: string, payload: unknown) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.DATA_EXPORT_FROM_EMAIL;
  if (!apiKey || !from) return { sent: false, reason: "Email delivery is not configured." };
  const attachment = Buffer.from(JSON.stringify(payload, null, 2), "utf8").toString("base64");
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to: [to],
      subject: "Your SameThing. data export",
      text: "Your requested SameThing. data export is attached as a JSON file.",
      attachments: [{ filename: "samething-data-export.json", content: attachment }],
    }),
  });
  if (!response.ok) throw new Error(`Email provider returned ${response.status}.`);
  return { sent: true };
}

export async function processPendingExports(limit = 10) {
  const db = supabaseAdmin as any;
  const { data: requests, error } = await db
    .from("account_data_requests")
    .select("id, user_id, categories")
    .eq("request_type", "export")
    .eq("status", "pending")
    .order("requested_at", { ascending: true })
    .limit(limit);
  if (error) throw new Error(error.message);
  let sent = 0;
  for (const request of requests ?? []) {
    const { data: userData } = await db.auth.admin.getUserById(request.user_id);
    const email = userData?.user?.email;
    if (!email) continue;
    const payload = await buildExport(request.user_id, request.categories as string[] | null);
    try {
      const result = await sendExportEmail(email, payload);
      if (!result.sent) {
        await db
          .from("account_data_requests")
          .update({ admin_note: result.reason })
          .eq("id", request.id);
        continue;
      }
      await db
        .from("account_data_requests")
        .update({
          status: "completed",
          handled_at: new Date().toISOString(),
          email_sent_at: new Date().toISOString(),
        })
        .eq("id", request.id);
      sent += 1;
    } catch (error) {
      await db
        .from("account_data_requests")
        .update({ admin_note: error instanceof Error ? error.message : "Email delivery failed." })
        .eq("id", request.id);
    }
  }
  return sent;
}

async function deleteUserData(userId: string) {
  const db = supabaseAdmin as any;
  const operations: Array<[string, string]> = [
    ["mentions", "author_user_id"],
    ["comments", "user_id"],
    ["votes", "user_id"],
    ["quotes", "user_id"],
    ["things", "user_id"],
    ["follows", "follower_id"],
    ["follows", "following_id"],
    ["feedback_prompt_responses", "user_id"],
    ["feedback", "user_id"],
    ["system_messages", "recipient_id"],
    ["api_keys", "user_id"],
    ["user_roles", "user_id"],
  ];
  for (const [table, column] of operations) {
    const { error } = await db.from(table).delete().eq(column, userId);
    if (error && !/does not exist|relation/i.test(error.message)) {
      throw new Error(`${table} deletion failed: ${error.message}`);
    }
  }
  const { removeParentId } = await import("@/lib/parental-id.server");
  if (!(await removeParentId(userId))) throw new Error("Parent ID photo deletion failed.");
  const { error } = await db.auth.admin.deleteUser(userId);
  if (error) throw new Error(`Auth deletion failed: ${error.message}`);
}

export async function processDueDeletions(limit = 10) {
  const db = supabaseAdmin as any;
  const { data: requests, error } = await db
    .from("account_data_requests")
    .select("id, user_id, requested_at, scheduled_for")
    .eq("request_type", "deletion")
    .eq("status", "scheduled")
    .lte("scheduled_for", new Date().toISOString())
    .order("scheduled_for", { ascending: true })
    .limit(limit);
  if (error) throw new Error(error.message);
  let deleted = 0;
  for (const request of requests ?? []) {
    const { data: userData } = await db.auth.admin.getUserById(request.user_id);
    if (!userData?.user) continue;
    const lastLogin = userData.user.last_sign_in_at
      ? new Date(userData.user.last_sign_in_at).getTime()
      : 0;
    const requestedAt = new Date(request.requested_at).getTime();
    if (lastLogin > requestedAt) {
      await cancelDeletion(request.user_id);
      continue;
    }
    await db
      .from("account_data_requests")
      .update({
        status: "completed",
        handled_at: new Date().toISOString(),
        admin_note: "Deleted after 30 days without a new login.",
      })
      .eq("id", request.id);
    await deleteUserData(request.user_id);
    deleted += 1;
  }
  return deleted;
}

// ---- Temporary profile pause --------------------------------------
// Nothing is deleted. Content is hidden through the existing `hidden` flag and
// tracked with `paused_hidden`, so moderation-hidden rows are never restored by mistake.
const PAUSE_TABLES = ["things", "quotes", "comments"] as const;

export async function pauseProfile(userId: string) {
  const db = supabaseAdmin as any;
  const { data: profile, error: readError } = await db
    .from("profiles")
    .select("paused_at, deletion_scheduled_for")
    .eq("id", userId)
    .maybeSingle();
  if (readError) return { ok: false as const, error: userErrorMessage(readError) };
  if (profile?.deletion_scheduled_for) {
    return {
      ok: false as const,
      error: "Cancel the scheduled deletion before pausing your profile.",
    };
  }
  if (profile?.paused_at) return { ok: true as const, pausedAt: profile.paused_at as string };
  const pausedAt = new Date().toISOString();
  const { error } = await db.from("profiles").update({ paused_at: pausedAt }).eq("id", userId);
  if (error) return { ok: false as const, error: userErrorMessage(error) };
  for (const table of PAUSE_TABLES) {
    const { error: hideError } = await db
      .from(table)
      .update({ hidden: true, paused_hidden: true })
      .eq("user_id", userId)
      .eq("hidden", false);
    if (hideError) {
      return { ok: false as const, error: "Could not pause your profile. Please try again." };
    }
  }
  return { ok: true as const, pausedAt };
}

export async function resumeProfile(userId: string) {
  const db = supabaseAdmin as any;
  let restoreError: unknown = null;
  for (const table of PAUSE_TABLES) {
    const { error } = await db
      .from(table)
      .update({ hidden: false, paused_hidden: false })
      .eq("user_id", userId)
      .eq("paused_hidden", true);
    if (error) {
      console.warn(`resume ${table} failed: ${error.message}`);
      restoreError ??= error;
    }
  }
  if (restoreError) return { ok: false as const };
  const { error: profileError } = await db
    .from("profiles")
    .update({ paused_at: null })
    .eq("id", userId);
  if (profileError) {
    console.warn(`resume profile failed: ${profileError.message}`);
    return { ok: false as const };
  }
  return { ok: true as const };
}

/** A paused profile comes back when its owner signs in again after the pause. */
export async function resumeIfSignedInAgain(userId: string, pausedAt: string) {
  const db = supabaseAdmin as any;
  const { data, error } = await db.auth.admin.getUserById(userId);
  if (error) throw new UserFacingError("Could not verify account sign-in state.");
  const lastLogin = data?.user?.last_sign_in_at ? new Date(data.user.last_sign_in_at).getTime() : 0;
  if (lastLogin > new Date(pausedAt).getTime()) {
    const result = await resumeProfile(userId);
    return result.ok;
  }
  return false;
}

export async function getPausedUserIds(ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const db = supabaseAdmin as any;
  const uniqueIds = Array.from(new Set(ids));
  const pausedIds = new Set<string>();
  for (let offset = 0; offset < uniqueIds.length; offset += 300) {
    const { data, error } = await db
      .from("profiles")
      .select("id")
      .in("id", uniqueIds.slice(offset, offset + 300))
      .not("paused_at", "is", null);
    if (error) {
      if (isMissingPostgresColumn(error, "paused_at")) return new Set();
      throw new UserFacingError("Could not verify paused account visibility.");
    }
    for (const row of data ?? []) pausedIds.add(row.id);
  }
  return pausedIds;
}
