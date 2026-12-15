// Admin server functions. All (except adminAccountLogin/adminStatus/adminLogout)
/* eslint-disable @typescript-eslint/no-explicit-any -- Admin reads newly migrated service-only tables before generated types refresh. */
// require a signed admin session backed by an active account membership.
import { createServerFn } from "@tanstack/react-start";
import { effectivePlan } from "@/lib/premium";
import { z } from "zod";
import {
  RESEARCH_API_AVAILABLE,
  RESEARCH_API_PAUSE_MESSAGE,
} from "@/lib/api/research-availability";
import { userErrorMessage } from "@/lib/user-errors";

async function assertAdmin(
  permission: import("@/lib/admin-rbac.server").AdminPermission = "admin:read",
) {
  const { requireAdminAccess } = await import("@/lib/admin-rbac.server");
  return requireAdminAccess(permission);
}

async function recordAdminAction(
  action: string,
  permission: import("@/lib/admin-rbac.server").AdminPermission,
) {
  const { recordAdminAudit } = await import("@/lib/admin-rbac.server");
  await recordAdminAudit({ action, permission });
}

async function findTargetOwnerId(
  db: any,
  targetType: string,
  targetId: string,
): Promise<string | null> {
  if (targetType === "user") return targetId;
  const table =
    targetType === "thing" || targetType === "comment" || targetType === "quote"
      ? targetType === "thing"
        ? "things"
        : targetType === "comment"
          ? "comments"
          : "quotes"
      : null;
  if (!table) return null;
  const { data } = await db.from(table).select("user_id").eq("id", targetId).maybeSingle();
  return data?.user_id ?? null;
}

async function sendAdminSystemMessage(
  db: any,
  recipientId: string | null,
  title: string,
  body: string,
  meta?: Record<string, unknown>,
): Promise<unknown | null> {
  if (!recipientId) return null;
  const { error } = await db.from("system_messages").insert({
    recipient_id: recipientId,
    kind: "moderation",
    title,
    body,
    meta: meta ?? {},
  });
  return error ?? null;
}

// ---------- auth ----------
export const adminAccountLogin = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ accessToken: z.string().min(20).max(4096) }).parse(input))
  .handler(async ({ data }) => {
    if (!process.env.ADMIN_SESSION_SECRET)
      return { ok: false as const, error: "Admin session is not configured." };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: authData, error: authError } = await supabaseAdmin.auth.getUser(data.accessToken);
    if (authError || !authData.user)
      return { ok: false as const, error: "Sign in to your SameThing. account first." };

    const { data: member, error: memberError } = await (supabaseAdmin as any)
      .from("admin_members")
      .select("user_id, username, permissions, active")
      .eq("user_id", authData.user.id)
      .maybeSingle();
    if (memberError || !member?.active)
      return { ok: false as const, error: "This account does not have active admin access." };

    const { data: profile, error: profileError } = await (supabaseAdmin as any)
      .from("profiles")
      .select("username")
      .eq("id", authData.user.id)
      .maybeSingle();
    if (profileError || !profile?.username)
      return { ok: false as const, error: "The admin account profile could not be verified." };

    const { getAdminSession } = await import("@/lib/admin-session.server");
    const session = await getAdminSession();
    await session.update({
      unlocked: true,
      at: Date.now(),
      actor_user_id: authData.user.id,
      mode: "account",
      username: profile.username,
      permissions: Array.isArray(member.permissions) ? member.permissions : [],
    });
    return { ok: true as const, mode: "account" as const, username: profile.username };
  });

export const adminStatus = createServerFn({ method: "GET" }).handler(async () => {
  const { getAdminStatus } = await import("@/lib/admin-rbac.server");
  return getAdminStatus();
});

export const adminLogout = createServerFn({ method: "POST" }).handler(async () => {
  const { getAdminSession } = await import("@/lib/admin-session.server");
  const s = await getAdminSession();
  await s.clear();
  return { ok: true };
});

// ---------- overview ----------
export const adminOverview = createServerFn({ method: "GET" }).handler(async () => {
  await assertAdmin("admin:read");
  await recordAdminAction("adminOverview", "admin:read");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const [
    users,
    things,
    quotes,
    comments,
    votes,
    follows,
    reports,
    feedback,
    premium,
    banned,
    prompts,
    apiKeys,
  ] = await Promise.all([
    supabaseAdmin.from("profiles").select("id", { count: "exact", head: true }),
    supabaseAdmin.from("things").select("id", { count: "exact", head: true }),
    supabaseAdmin.from("quotes").select("id", { count: "exact", head: true }),
    supabaseAdmin.from("comments").select("id", { count: "exact", head: true }),
    supabaseAdmin.from("votes").select("id", { count: "exact", head: true }),
    supabaseAdmin.from("follows" as never).select("id", { count: "exact", head: true }),
    supabaseAdmin
      .from("reports")
      .select("id", { count: "exact", head: true })
      .eq("status" as never, "open"),
    supabaseAdmin.from("feedback").select("id", { count: "exact", head: true }),
    supabaseAdmin
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("plan", "premium"),
    supabaseAdmin
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .not("banned_at", "is", null),
    (supabaseAdmin as any).from("feedback_prompts").select("id", { count: "exact", head: true }),
    (supabaseAdmin as any)
      .from("api_keys")
      .select("id", { count: "exact", head: true })
      .is("revoked_at", null),
  ]);
  return {
    users: users.count ?? 0,
    things: things.count ?? 0,
    quotes: quotes.count ?? 0,
    comments: comments.count ?? 0,
    votes: votes.count ?? 0,
    follows: follows.count ?? 0,
    openReports: reports.count ?? 0,
    feedback: feedback.count ?? 0,
    premium: premium.count ?? 0,
    banned: banned.count ?? 0,
    prompts: prompts.count ?? 0,
    activeApiKeys: apiKeys.count ?? 0,
  };
});

// ---------- users ----------
export const adminListUsers = createServerFn({ method: "GET" })
  .inputValidator((i: { q?: string; limit?: number; offset?: number }) =>
    z
      .object({
        q: z.string().optional(),
        limit: z.number().int().min(1).max(100).default(50),
        offset: z.number().int().min(0).default(0),
      })
      .parse(i),
  )
  .handler(async ({ data }) => {
    await assertAdmin("users:read");
    await recordAdminAction("adminListUsers", "users:read");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let q = supabaseAdmin
      .from("profiles")
      .select(
        "id, username, emoji, avatar_url, bio, plan, language, created_at, warnings_count, banned_at, ban_reason, rare_thing_count, gender, age_range",
        { count: "exact" },
      )
      .order("created_at", { ascending: false })
      .range(data.offset, data.offset + data.limit - 1);
    if (data.q) q = q.ilike("username", `%${data.q}%`);
    const { data: rows, count } = await q;
    return { items: rows ?? [], total: count ?? 0 };
  });

export const adminUserDetail = createServerFn({ method: "GET" })
  .inputValidator((i: { id: string }) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data }) => {
    await assertAdmin("users:read");
    await recordAdminAction("adminUserDetail", "users:read");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [profileRes, authRes, thingsRes, commentsRes, votesRes, feedbackRes, mentionsRes] =
      await Promise.all([
        supabaseAdmin.from("profiles").select("*").eq("id", data.id).maybeSingle(),
        supabaseAdmin.auth.admin.getUserById(data.id),
        supabaseAdmin
          .from("things")
          .select(
            "id, title, tags, created_at, hidden, same_count, nah_count, total_votes, is_anonymous",
          )
          .eq("user_id", data.id)
          .order("created_at", { ascending: false })
          .limit(50),
        supabaseAdmin
          .from("comments")
          .select("id, thing_id, text, created_at, hidden")
          .eq("user_id", data.id)
          .order("created_at", { ascending: false })
          .limit(50),
        supabaseAdmin
          .from("votes")
          .select("id, thing_id, vote_type, created_at")
          .eq("user_id", data.id)
          .order("created_at", { ascending: false })
          .limit(50),
        supabaseAdmin
          .from("feedback")
          .select("id, message, rating, created_at, replied_at")
          .eq("user_id", data.id)
          .order("created_at", { ascending: false })
          .limit(30),
        supabaseAdmin
          .from("mentions" as never)
          .select("id, thing_id, comment_id, created_at")
          .eq("mentioned_user_id", data.id)
          .order("created_at", { ascending: false })
          .limit(30),
      ]);
    const u = authRes.data?.user;
    // Collect tag usage from user's things
    const tagCounts = new Map<string, number>();
    for (const t of (thingsRes.data ?? []) as Array<{ tags: string[] }>) {
      for (const tag of t.tags ?? []) tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
    }
    const tags = Array.from(tagCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([tag, count]) => ({ tag, count }));
    return {
      profile: profileRes.data,
      auth: u
        ? {
            email: u.email,
            phone: u.phone,
            provider: u.app_metadata?.provider ?? null,
            created_at: u.created_at,
            last_sign_in_at: u.last_sign_in_at,
          }
        : null,
      things: thingsRes.data ?? [],
      comments: commentsRes.data ?? [],
      votes: votesRes.data ?? [],
      feedback: feedbackRes.data ?? [],
      mentions: mentionsRes.data ?? [],
      tags,
    };
  });

export const adminBanUser = createServerFn({ method: "POST" })
  .inputValidator((i: { id: string; reason: string; ban: boolean }) =>
    z
      .object({ id: z.string().uuid(), reason: z.string().max(500).default(""), ban: z.boolean() })
      .parse(i),
  )
  .handler(async ({ data }) => {
    await assertAdmin("users:write");
    await recordAdminAction("adminBanUser", "users:write");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("profiles")
      .update({
        banned_at: data.ban ? new Date().toISOString() : null,
        ban_reason: data.ban ? data.reason || null : null,
      })
      .eq("id", data.id);
    if (error) return { ok: false as const, error: userErrorMessage(error) };
    const db = supabaseAdmin as any;
    if (data.ban) {
      await sendAdminSystemMessage(
        db,
        data.id,
        "Your account has been banned",
        data.reason || "Your account has been restricted by SameThing moderators.",
      );
    } else {
      await sendAdminSystemMessage(
        db,
        data.id,
        "Your account ban was removed",
        "You can use SameThing again. Please follow the community rules.",
      );
    }
    return { ok: true as const };
  });

export const adminSuspendUser = createServerFn({ method: "POST" })
  .inputValidator((i: { id: string; days: number | null; reason?: string }) =>
    z
      .object({
        id: z.string().uuid(),
        days: z.number().int().min(1).max(365).nullable(),
        reason: z.string().max(500).default(""),
      })
      .parse(i),
  )
  .handler(async ({ data }) => {
    await assertAdmin("users:write");
    await recordAdminAction("adminSuspendUser", "users:write");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;
    const now = new Date();
    const until = data.days ? new Date(now.getTime() + data.days * 86_400_000).toISOString() : null;
    const { error } = await db
      .from("profiles")
      .update({
        suspended_until: until,
        suspended_at: until ? now.toISOString() : null,
        suspension_reason: until ? data.reason || null : null,
      })
      .eq("id", data.id);
    if (error) return { ok: false as const, error: userErrorMessage(error) };
    if (until) {
      await sendAdminSystemMessage(
        db,
        data.id,
        "Your account has been suspended",
        `${data.reason || "Your account has been paused by SameThing moderators."} You can sign in again after ${new Date(until).toLocaleDateString("en-GB")}.`,
      );
    } else {
      await db
        .from("suspension_appeals")
        .update({
          status: "approved",
          admin_response: "Your suspension was lifted by moderators.",
          reviewed_at: now.toISOString(),
        })
        .eq("user_id", data.id)
        .eq("status", "pending");
      await sendAdminSystemMessage(
        db,
        data.id,
        "Your account suspension was lifted",
        "You can use SameThing again. Please follow the community rules.",
      );
    }
    return { ok: true as const, suspendedUntil: until };
  });

export const adminListSuspensionAppeals = createServerFn({ method: "GET" })
  .inputValidator((input) =>
    z.object({ status: z.enum(["pending", "all"]).default("pending") }).parse(input),
  )
  .handler(async ({ data }) => {
    await assertAdmin("users:read");
    await recordAdminAction("adminListSuspensionAppeals", "users:read");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;
    let query = db
      .from("suspension_appeals")
      .select(
        "id, user_id, message, status, admin_response, reviewed_by, reviewed_at, created_at, suspension_started_at, suspended_until_snapshot, suspension_reason_snapshot",
      )
      .order("created_at", { ascending: data.status === "pending" })
      .limit(100);
    if (data.status === "pending") query = query.eq("status", "pending");
    const { data: rows, error } = await query;
    if (error) throw new Error(error.message);
    const ids = Array.from(new Set((rows ?? []).map((row: any) => row.user_id)));
    const { data: profiles } = ids.length
      ? await db.from("profiles").select("id, username, emoji").in("id", ids)
      : { data: [] };
    const profileMap = new Map((profiles ?? []).map((profile: any) => [profile.id, profile]));
    return {
      items: (rows ?? []).map((row: any) => ({
        ...row,
        profile: profileMap.get(row.user_id) ?? null,
      })),
    };
  });

export const adminResolveSuspensionAppeal = createServerFn({ method: "POST" })
  .inputValidator((i: { id: string; decision: "approved" | "denied"; response?: string }) =>
    z
      .object({
        id: z.string().uuid(),
        decision: z.enum(["approved", "denied"]),
        response: z.string().trim().max(1000).default(""),
      })
      .parse(i),
  )
  .handler(async ({ data }) => {
    const actor = await assertAdmin("users:write");
    await recordAdminAction("adminResolveSuspensionAppeal", "users:write");
    if (data.decision === "denied" && data.response.length < 3) {
      return { ok: false as const, error: "Write a short reason so the person understands." };
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;
    const { data: userId, error } = await db.rpc("admin_resolve_suspension_appeal", {
      p_appeal_id: data.id,
      p_decision: data.decision,
      p_response: data.response,
      p_reviewed_by: actor.username,
    });
    if (error) {
      console.error("adminResolveSuspensionAppeal transaction failed:", error);
      const message = error.message.toLowerCase();
      if (message.includes("appeal_not_found"))
        return { ok: false as const, error: "Appeal not found." };
      if (message.includes("appeal_already_decided"))
        return { ok: false as const, error: "This appeal was already decided." };
      if (message.includes("appeal_stale_suspension")) {
        return {
          ok: false as const,
          error: "This appeal belongs to an older suspension. Deny it or review the user directly.",
        };
      }
      if (message.includes("appeal_denial_reason_required")) {
        return { ok: false as const, error: "Write a short reason so the person understands." };
      }
      return {
        ok: false as const,
        error: "Could not confirm the appeal decision. Refresh the list before trying again.",
      };
    }
    if (typeof userId !== "string") {
      console.error("adminResolveSuspensionAppeal returned no user ID:", userId);
      return {
        ok: false as const,
        error: "Could not confirm the appeal decision. Refresh the list before trying again.",
      };
    }

    let notificationError: unknown | null = null;
    try {
      if (data.decision === "approved") {
        notificationError = await sendAdminSystemMessage(
          db,
          userId,
          "Your appeal was accepted",
          `${data.response ? `${data.response} ` : ""}Your suspension was lifted. You can use SameThing again.`,
        );
      } else {
        notificationError = await sendAdminSystemMessage(
          db,
          userId,
          "Your appeal was reviewed",
          `We reviewed your appeal and the suspension stays in place. ${data.response}`,
        );
      }
    } catch (error) {
      notificationError = error;
    }
    if (notificationError) {
      const code = (notificationError as { code?: string }).code;
      console.error(
        "Suspension appeal decision committed, but inbox notification insertion failed.",
        code ?? "unknown error",
      );
      return { ok: true as const, notificationSent: false as const };
    }
    return { ok: true as const, notificationSent: true as const };
  });

export const adminSetPlan = createServerFn({ method: "POST" })
  .inputValidator((i: { id: string; plan: "free" | "premium" }) =>
    z.object({ id: z.string().uuid(), plan: z.enum(["free", "premium"]) }).parse(i),
  )
  .handler(async ({ data }) => {
    await assertAdmin("users:write");
    await recordAdminAction("adminSetPlan", "users:write");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("profiles").update({ plan: data.plan }).eq("id", data.id);
    await supabaseAdmin.from("system_messages").insert({
      recipient_id: data.id,
      kind: "system",
      title: data.plan === "premium" ? "✦ PremiumThing. unlocked" : "PremiumThing. ended",
      body:
        data.plan === "premium"
          ? "Your account is now PremiumThing. — themes, exclusive icons and the golden ring are yours."
          : "Your PremiumThing. access has ended. Themes and premium icons are locked again.",
      link: "/premium",
    } as never);
    return { ok: true };
  });

const PremiumAccessInput = z.object({
  id: z.string().uuid(),
  grant: z.boolean(),
  duration_days: z.union([z.literal("forever"), z.number().int().min(1).max(90)]),
});

export const adminSetPremiumAccess = createServerFn({ method: "POST" })
  .inputValidator((i) => PremiumAccessInput.parse(i))
  .handler(async ({ data }) => {
    await assertAdmin("users:write");
    await recordAdminAction("adminSetPremiumAccess", "users:write");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const premiumUntil =
      data.grant && data.duration_days !== "forever"
        ? new Date(Date.now() + data.duration_days * 24 * 60 * 60 * 1000).toISOString()
        : null;
    const { error } = await supabaseAdmin
      .from("profiles")
      .update({
        plan: data.grant ? "premium" : "free",
        premium_until: data.grant ? premiumUntil : null,
      } as never)
      .eq("id", data.id);
    if (error) return { ok: false as const, error: userErrorMessage(error) };
    await supabaseAdmin.from("system_messages" as never).insert({
      recipient_id: data.id,
      kind: "system",
      title: data.grant ? "✦ PremiumThing. unlocked" : "PremiumThing. ended",
      body: data.grant
        ? data.duration_days === "forever"
          ? "Your PremiumThing. access is now unlimited."
          : `Your PremiumThing. access is active for ${data.duration_days} days.`
        : "Your PremiumThing. access has ended.",
      link: "/premium",
    } as never);
    return { ok: true as const, premium_until: premiumUntil };
  });

export const adminWarnUser = createServerFn({ method: "POST" })
  .inputValidator((i: { id: string; note: string }) =>
    z.object({ id: z.string().uuid(), note: z.string().min(1).max(500) }).parse(i),
  )
  .handler(async ({ data }) => {
    await assertAdmin("users:write");
    await recordAdminAction("adminWarnUser", "users:write");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: p } = await supabaseAdmin
      .from("profiles")
      .select("warnings_count")
      .eq("id", data.id)
      .maybeSingle();
    await supabaseAdmin
      .from("profiles")
      .update({ warnings_count: ((p?.warnings_count as number | undefined) ?? 0) + 1 })
      .eq("id", data.id);
    await supabaseAdmin.from("system_messages" as never).insert({
      recipient_id: data.id,
      kind: "warning",
      title: "Warning from moderators",
      body: data.note,
    } as never);
    return { ok: true };
  });

// ---------- things ----------
export const adminListThings = createServerFn({ method: "GET" })
  .inputValidator((i: { q?: string; limit?: number; offset?: number }) =>
    z
      .object({
        q: z.string().optional(),
        limit: z.number().int().min(1).max(100).default(30),
        offset: z.number().int().min(0).default(0),
      })
      .parse(i),
  )
  .handler(async ({ data }) => {
    await assertAdmin("content:read");
    await recordAdminAction("adminListThings", "content:read");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let q = supabaseAdmin
      .from("things")
      .select(
        "id, user_id, title, raw_text, tags, created_at, hidden, same_count, nah_count, total_votes, report_count, comment_count, is_anonymous",
        { count: "exact" },
      )
      .order("created_at", { ascending: false })
      .range(data.offset, data.offset + data.limit - 1);
    if (data.q) q = q.ilike("title", `%${data.q}%`);
    const { data: rows, count } = await q;
    return { items: rows ?? [], total: count ?? 0 };
  });

export const adminHideThing = createServerFn({ method: "POST" })
  .inputValidator((i: { id: string; hidden: boolean }) =>
    z.object({ id: z.string().uuid(), hidden: z.boolean() }).parse(i),
  )
  .handler(async ({ data }) => {
    await assertAdmin("content:write");
    await recordAdminAction("adminHideThing", "content:write");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;
    const { data: target, error: targetError } = await db
      .from("things")
      .select("user_id")
      .eq("id", data.id)
      .maybeSingle();
    if (targetError || !target) return { ok: false as const, error: "Thing not found." };
    const ownerId = target.user_id as string | null;
    let ownerPaused = false;
    if (ownerId) {
      const { data: profile, error: profileError } = await db
        .from("profiles")
        .select("paused_at")
        .eq("id", ownerId)
        .maybeSingle();
      if (profileError) return { ok: false as const, error: "Could not verify owner status." };
      ownerPaused = Boolean(profile?.paused_at);
    }
    const patch = data.hidden
      ? { hidden: true, paused_hidden: false }
      : ownerPaused
        ? { hidden: true, paused_hidden: true }
        : { hidden: false, paused_hidden: false };
    const { error } = await db.from("things").update(patch).eq("id", data.id);
    if (error) return { ok: false as const, error: userErrorMessage(error) };
    await sendAdminSystemMessage(
      db,
      ownerId,
      data.hidden ? "Your Thing was hidden" : "Your Thing is visible again",
      data.hidden
        ? "A moderator hid your Thing after reviewing it."
        : "A moderator restored your Thing.",
      { thing_id: data.id },
    );
    return { ok: true as const };
  });

export const adminDeleteThing = createServerFn({ method: "POST" })
  .inputValidator((i: { id: string }) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data }) => {
    await assertAdmin("content:delete");
    await recordAdminAction("adminDeleteThing", "content:delete");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;
    const ownerId = await findTargetOwnerId(db, "thing", data.id);
    await db.from("comments").delete().eq("thing_id", data.id);
    await supabaseAdmin.from("votes").delete().eq("thing_id", data.id);
    await supabaseAdmin
      .from("mentions" as never)
      .delete()
      .eq("thing_id", data.id);
    const { error } = await db.from("things").delete().eq("id", data.id);
    if (error) return { ok: false as const, error: userErrorMessage(error) };
    await sendAdminSystemMessage(
      db,
      ownerId,
      "Your Thing was removed",
      "A moderator removed your Thing after reviewing a report.",
      { thing_id: data.id },
    );
    return { ok: true as const };
  });

// ---------- reports & privacy queue ----------
const ReportListInput = z.object({
  status: z.enum(["open", "in_review", "resolved", "dismissed", "all"]).default("open"),
  limit: z.number().int().min(1).max(100).default(50),
  offset: z.number().int().min(0).default(0),
  target_id: z.string().uuid().optional(),
});

export const adminListReports = createServerFn({ method: "GET" })
  .inputValidator((input) => ReportListInput.parse(input))
  .handler(async ({ data }) => {
    await assertAdmin("reports:read");
    await recordAdminAction("adminListReports", "reports:read");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;
    let query = db
      .from("reports")
      .select(
        "id, target_type, target_id, reporter_id, reason, created_at, status, resolved_at, resolved_by, resolution, admin_note",
        { count: "exact" },
      )
      .order("created_at", { ascending: false })
      .range(data.offset, data.offset + data.limit - 1);
    if (data.status !== "all") query = query.eq("status", data.status);
    if (data.target_id) query = query.eq("target_id", data.target_id);
    const { data: reports, count, error } = await query;
    if (error) throw new Error(error.message);
    const rows = (reports ?? []) as Array<Record<string, any>>;
    const ids = Array.from(
      new Set(
        rows.flatMap((row) =>
          [row.reporter_id, row.target_type === "user" ? row.target_id : null].filter(Boolean),
        ),
      ),
    );
    const { data: profiles } = ids.length
      ? await db
          .from("profiles")
          .select("id, username, emoji, plan, warnings_count, banned_at")
          .in("id", ids)
      : { data: [] };
    const profileMap = new Map((profiles ?? []).map((profile: any) => [profile.id, profile]));
    const thingIds = rows.filter((row) => row.target_type === "thing").map((row) => row.target_id);
    const commentIds = rows
      .filter((row) => row.target_type === "comment")
      .map((row) => row.target_id);
    const quoteIds = rows.filter((row) => row.target_type === "quote").map((row) => row.target_id);
    const [{ data: things }, { data: comments }, { data: quotes }] = await Promise.all([
      thingIds.length
        ? db.from("things").select("id, title, simplified_text, user_id, hidden").in("id", thingIds)
        : { data: [] },
      commentIds.length
        ? db
            .from("comments")
            .select("id, text, user_id, thing_id, quote_id, hidden")
            .in("id", commentIds)
        : { data: [] },
      quoteIds.length
        ? db.from("quotes").select("id, text, user_id, hidden").in("id", quoteIds)
        : { data: [] },
    ]);
    const targetMap = new Map<string, any>();
    for (const row of things ?? []) targetMap.set(`thing:${row.id}`, row);
    for (const row of comments ?? []) targetMap.set(`comment:${row.id}`, row);
    for (const row of quotes ?? []) targetMap.set(`quote:${row.id}`, row);
    return {
      items: rows.map((row) => ({
        ...row,
        reporter: profileMap.get(row.reporter_id) ?? null,
        target_user: row.target_type === "user" ? (profileMap.get(row.target_id) ?? null) : null,
        target:
          row.target_type === "user"
            ? null
            : (targetMap.get(`${row.target_type}:${row.target_id}`) ?? null),
        owner:
          row.target_type === "user"
            ? (profileMap.get(row.target_id) ?? null)
            : (profileMap.get(targetMap.get(`${row.target_type}:${row.target_id}`)?.user_id) ??
              null),
      })),
      total: count ?? rows.length,
    };
  });

const ReportActionInput = z.object({
  report_id: z.string().uuid(),
  status: z.enum(["in_review", "resolved", "dismissed"]),
  action: z.enum(["none", "hide", "delete"]).default("none"),
  admin_note: z.string().max(1000).default(""),
});

export const adminResolveReport = createServerFn({ method: "POST" })
  .inputValidator((input) => ReportActionInput.parse(input))
  .handler(async ({ data }) => {
    await assertAdmin("reports:write");
    await recordAdminAction("adminResolveReport", "reports:write");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;
    const { data: report, error: reportError } = await db
      .from("reports")
      .select("id, target_type, target_id")
      .eq("id", data.report_id)
      .maybeSingle();
    if (reportError || !report) return { ok: false as const, error: "Report not found." };
    const targetType = report.target_type as "thing" | "comment" | "quote" | "user";
    let ownerId: string | null = targetType === "user" ? report.target_id : null;
    if (targetType === "thing") {
      const { data: item } = await db
        .from("things")
        .select("user_id")
        .eq("id", report.target_id)
        .maybeSingle();
      ownerId = item?.user_id ?? null;
      if (data.action === "hide") {
        const { error } = await db
          .from("things")
          .update({ hidden: true, paused_hidden: false })
          .eq("id", report.target_id);
        if (error) return { ok: false as const, error: userErrorMessage(error) };
      }
      if (data.action === "delete") await db.from("things").delete().eq("id", report.target_id);
    } else if (targetType === "comment") {
      const { data: item } = await db
        .from("comments")
        .select("user_id")
        .eq("id", report.target_id)
        .maybeSingle();
      ownerId = item?.user_id ?? null;
      if (data.action === "hide") {
        const { error } = await db
          .from("comments")
          .update({ hidden: true, paused_hidden: false })
          .eq("id", report.target_id);
        if (error) return { ok: false as const, error: userErrorMessage(error) };
      }
      if (data.action === "delete") await db.from("comments").delete().eq("id", report.target_id);
    } else if (targetType === "quote") {
      const { data: item } = await db
        .from("quotes")
        .select("user_id")
        .eq("id", report.target_id)
        .maybeSingle();
      ownerId = item?.user_id ?? null;
      if (data.action === "hide") {
        const { error } = await db
          .from("quotes")
          .update({ hidden: true, paused_hidden: false })
          .eq("id", report.target_id);
        if (error) return { ok: false as const, error: userErrorMessage(error) };
      }
      if (data.action === "delete") await db.from("quotes").delete().eq("id", report.target_id);
    }
    if (ownerId && data.action !== "none") {
      const messages: Record<string, { title: string; body: string }> = {
        hide: {
          title: "Reported content was hidden",
          body: "A moderator hid content connected to a report. Please review the community rules.",
        },
        delete: {
          title: "Reported content was removed",
          body: "A moderator removed content connected to a report. Please review the community rules.",
        },
      };
      const message = messages[data.action];
      if (message)
        await sendAdminSystemMessage(db, ownerId, message.title, message.body, {
          report_id: data.report_id,
          action: data.action,
          target_type: targetType,
          target_id: report.target_id,
        });
    }
    const { error } = await db
      .from("reports")
      .update({
        status: data.status,
        resolved_at: data.status === "in_review" ? null : new Date().toISOString(),
        resolution: data.action,
        admin_note: data.admin_note || null,
      })
      .eq("id", data.report_id);
    if (error) return { ok: false as const, error: userErrorMessage(error) };
    return { ok: true as const };
  });

const ReportMessageInput = z.object({
  report_id: z.string().uuid(),
  title: z.string().trim().min(1).max(120),
  body: z.string().trim().min(1).max(2000),
});

export const adminSendReportMessage = createServerFn({ method: "POST" })
  .inputValidator((input) => ReportMessageInput.parse(input))
  .handler(async ({ data }) => {
    await assertAdmin("reports:write");
    await recordAdminAction("adminSendReportMessage", "reports:write");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;
    const { data: report, error: reportError } = await db
      .from("reports")
      .select("id, target_type, target_id")
      .eq("id", data.report_id)
      .maybeSingle();
    if (reportError || !report) return { ok: false as const, error: "Report not found." };
    const ownerId = await findTargetOwnerId(db, report.target_type, report.target_id);
    if (!ownerId) return { ok: false as const, error: "The reported user is no longer available." };
    await sendAdminSystemMessage(db, ownerId, data.title, data.body, {
      report_id: data.report_id,
      manual: true,
    });
    return { ok: true as const };
  });

export const adminListAccountDataRequests = createServerFn({ method: "GET" }).handler(async () => {
  await assertAdmin("support:read");
  await recordAdminAction("adminListAccountDataRequests", "support:read");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db = supabaseAdmin as any;
  const { data, error } = await db
    .from("account_data_requests")
    .select("id, user_id, request_type, status, requested_at, handled_at, handled_by, admin_note")
    .order("requested_at", { ascending: true })
    .limit(100);
  if (error) throw new Error(error.message);
  const ids = Array.from(new Set((data ?? []).map((row: any) => row.user_id)));
  const { data: profiles } = ids.length
    ? await db.from("profiles").select("id, username, emoji, plan").in("id", ids)
    : { data: [] };
  const profileMap = new Map((profiles ?? []).map((profile: any) => [profile.id, profile]));
  return {
    items: (data ?? []).map((row: any) => ({
      ...row,
      profile: profileMap.get(row.user_id) ?? null,
    })),
  };
});

export const adminClearAccountDataRequests = createServerFn({ method: "POST" }).handler(
  async () => {
    await assertAdmin("support:write");
    await recordAdminAction("adminClearAccountDataRequests", "support:write");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await (supabaseAdmin as any)
      .from("account_data_requests")
      .delete()
      .not("id", "is", null);
    if (error) return { ok: false as const, error: userErrorMessage(error) };
    return { ok: true as const };
  },
);

const AccountRequestActionInput = z.object({
  request_id: z.string().uuid(),
  status: z.enum(["in_progress", "completed", "rejected", "cancelled"]),
  admin_note: z.string().max(1000).default(""),
});

export const adminUpdateAccountDataRequest = createServerFn({ method: "POST" })
  .inputValidator((input) => AccountRequestActionInput.parse(input))
  .handler(async ({ data }) => {
    await assertAdmin("support:write");
    await recordAdminAction("adminUpdateAccountDataRequest", "support:write");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: session } = await (supabaseAdmin as any).auth.getSession();
    const adminId = session?.session?.user?.id ?? null;
    const { error } = await (supabaseAdmin as any)
      .from("account_data_requests")
      .update({
        status: data.status,
        handled_at: ["completed", "rejected", "cancelled"].includes(data.status)
          ? new Date().toISOString()
          : null,
        handled_by: adminId,
        admin_note: data.admin_note || null,
      })
      .eq("id", data.request_id);
    if (error) return { ok: false as const, error: userErrorMessage(error) };
    return { ok: true as const };
  });

// ---------- support queue -------------------------------------------
export const adminListSupportRequests = createServerFn({ method: "GET" })
  .inputValidator((input) =>
    z
      .object({
        status: z.enum(["open", "in_progress", "resolved", "closed", "all"]).default("open"),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    await assertAdmin("support:read");
    await recordAdminAction("adminListSupportRequests", "support:read");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;
    let query = db
      .from("support_requests")
      .select(
        "id, user_id, subject, message, screenshot_name, status, created_at, handled_at, handled_by, admin_note",
      )
      .order("created_at", { ascending: true })
      .limit(100);
    if (data.status !== "all") query = query.eq("status", data.status);
    const { data: requests, error } = await query;
    if (error) throw new Error(error.message);
    const ids = Array.from(new Set((requests ?? []).map((row: any) => row.user_id)));
    const { data: profiles } = ids.length
      ? await db.from("profiles").select("id, username, emoji, plan, premium_until").in("id", ids)
      : { data: [] };
    const profileMap = new Map((profiles ?? []).map((profile: any) => [profile.id, profile]));
    const items = (requests ?? []).map((row: any) => {
      const replyEmailMatch =
        typeof row.message === "string" ? row.message.match(/^\[Reply email:([^\]]+)\]\n\n/) : null;
      return {
        ...row,
        message: replyEmailMatch ? row.message.slice(replyEmailMatch[0].length) : row.message,
        reply_to_email: replyEmailMatch?.[1]?.trim() ?? null,
        profile: profileMap.get(row.user_id) ?? null,
      };
    });
    items.sort((left: any, right: any) => {
      const premiumRank = (profile: any) => {
        return effectivePlan(profile) === "premium" ? 1 : 0;
      };
      return (
        premiumRank(right.profile) - premiumRank(left.profile) ||
        new Date(left.created_at).getTime() - new Date(right.created_at).getTime()
      );
    });
    return { items };
  });

const SupportActionInput = z.object({
  request_id: z.string().uuid(),
  status: z.enum(["open", "in_progress", "resolved", "closed"]),
  title: z.string().trim().max(120).default("Reply from SameThing Support"),
  body: z.string().trim().max(2000).default(""),
  email_sent: z.boolean().default(false),
});

export const adminUpdateSupportRequest = createServerFn({ method: "POST" })
  .inputValidator((input) => SupportActionInput.parse(input))
  .handler(async ({ data }) => {
    await assertAdmin("support:write");
    await recordAdminAction("adminUpdateSupportRequest", "support:write");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;
    const { data: request, error: requestError } = await db
      .from("support_requests")
      .select("id, user_id, subject, message")
      .eq("id", data.request_id)
      .maybeSingle();
    if (requestError || !request)
      return { ok: false as const, error: "Support request not found." };
    const replyEmailMatch =
      typeof request.message === "string"
        ? request.message.match(/^\[Reply email:([^\]]+)\]\n\n/)
        : null;
    const replyEmail = replyEmailMatch?.[1]?.trim();
    if (data.status === "resolved" && data.body && replyEmail && !data.email_sent)
      return { ok: false as const, error: "Send the reply to the contact email before resolving." };
    if (data.status === "resolved" && data.body && data.email_sent && !replyEmail)
      return { ok: false as const, error: "This request has no contact email address." };
    if (data.status === "resolved" && replyEmail && !data.body)
      return { ok: false as const, error: "Add the email reply before resolving this request." };
    if (data.body) {
      const { data: existingNotice, error: noticeLookupError } = await db
        .from("system_messages")
        .select("id")
        .eq("recipient_id", request.user_id)
        .eq("kind", "moderation")
        .contains("meta", { support_request_id: data.request_id })
        .limit(1)
        .maybeSingle();
      if (noticeLookupError)
        return { ok: false as const, error: "Could not check the inbox reply." };
      if (!existingNotice) {
        const { error: noticeError } = await db.from("system_messages").insert({
          recipient_id: request.user_id,
          kind: "moderation",
          title: data.email_sent
            ? "We replied by email"
            : data.title || "Reply from SameThing Support",
          body: data.email_sent
            ? `We sent a reply about “${request.subject}” to ${replyEmail}. Check your email.\n\n${data.body}`
            : data.body,
          meta: { support_request_id: data.request_id },
        });
        if (noticeError) return { ok: false as const, error: "Could not send the inbox reply." };
      }
    }
    const { error } = await db
      .from("support_requests")
      .update({
        status: data.status,
        handled_at: ["resolved", "closed"].includes(data.status) ? new Date().toISOString() : null,
        admin_note: data.body || null,
      })
      .eq("id", data.request_id);
    if (error) return { ok: false as const, error: userErrorMessage(error) };
    return { ok: true as const };
  });

// ---------- feedback ----------
export const adminListFeedback = createServerFn({ method: "GET" })
  .inputValidator((i: { limit?: number; offset?: number; onlyOpen?: boolean }) =>
    z
      .object({
        limit: z.number().int().min(1).max(100).default(50),
        offset: z.number().int().min(0).default(0),
        onlyOpen: z.boolean().default(false),
      })
      .parse(i),
  )
  .handler(async ({ data }) => {
    await assertAdmin("support:read");
    await recordAdminAction("adminListFeedback", "support:read");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let q = supabaseAdmin
      .from("feedback")
      .select("id, user_id, message, rating, user_agent, created_at, replied_at", {
        count: "exact",
      })
      .order("created_at", { ascending: false })
      .range(data.offset, data.offset + data.limit - 1);
    if (data.onlyOpen) q = q.is("replied_at", null);
    const { data: rows, count } = await q;
    const ids = Array.from(new Set((rows ?? []).map((r) => r.user_id).filter(Boolean))) as string[];
    let userMap = new Map<string, { username: string; emoji: string }>();
    if (ids.length) {
      const { data: profs } = await supabaseAdmin
        .from("profiles")
        .select("id, username, emoji")
        .in("id", ids);
      userMap = new Map((profs ?? []).map((p) => [p.id, { username: p.username, emoji: p.emoji }]));
    }
    return {
      items: (rows ?? []).map((r) => ({
        ...r,
        user: r.user_id ? (userMap.get(r.user_id) ?? null) : null,
      })),
      total: count ?? 0,
    };
  });

export const adminReplyFeedback = createServerFn({ method: "POST" })
  .inputValidator((i: { feedback_id: string; message: string }) =>
    z.object({ feedback_id: z.string().uuid(), message: z.string().min(1).max(2000) }).parse(i),
  )
  .handler(async ({ data }) => {
    await assertAdmin("support:write");
    await recordAdminAction("adminReplyFeedback", "support:write");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: fb } = await supabaseAdmin
      .from("feedback")
      .select("id, user_id, message")
      .eq("id", data.feedback_id)
      .maybeSingle();
    if (!fb?.user_id) return { ok: false, error: "Feedback has no user." };
    await supabaseAdmin.from("system_messages" as never).insert({
      recipient_id: fb.user_id,
      kind: "feedback_reply",
      title: "Reply to your feedback",
      body: data.message,
      meta: { original: fb.message, feedback_id: fb.id },
    } as never);
    await supabaseAdmin
      .from("feedback")
      .update({ replied_at: new Date().toISOString() })
      .eq("id", data.feedback_id);
    return { ok: true };
  });

// ---------- feedback prompts / in-app ads ----------
const FeedbackPromptInput = z.object({
  id: z.string().uuid().nullable().optional(),
  title: z.string().trim().min(3).max(120),
  body: z.string().trim().min(3).max(1000),
  button_label: z.string().trim().min(2).max(40),
  active: z.boolean(),
  duration: z.enum(["1h", "7d", "14d", "custom", "forever"]),
  custom_duration_value: z.number().int().min(1).max(525600).optional(),
  custom_duration_unit: z.enum(["minutes", "hours", "days", "weeks", "months"]).optional(),
});

export const adminListFeedbackPrompts = createServerFn({ method: "GET" }).handler(async () => {
  await assertAdmin("ads:read");
  await recordAdminAction("adminListFeedbackPrompts", "ads:read");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  let { data: prompts, error } = await (supabaseAdmin as any)
    .from("feedback_prompts")
    .select("id, title, body, button_label, active, expires_at, created_at, updated_at")
    .order("updated_at", { ascending: false })
    .limit(50);
  if (error) {
    const legacy = await (supabaseAdmin as any)
      .from("feedback_prompts")
      .select("id, title, body, button_label, active, created_at, updated_at")
      .order("updated_at", { ascending: false })
      .limit(50);
    if (legacy.error) return { items: [], error: userErrorMessage(legacy.error) };
    prompts = (legacy.data ?? []).map((item: Record<string, unknown>) => ({
      ...item,
      expires_at: null,
    }));
    error = null;
  }

  const ids = (prompts ?? []).map((prompt: { id: string }) => prompt.id);
  const { data: responses } = ids.length
    ? await (supabaseAdmin as any)
        .from("feedback_prompt_responses")
        .select("prompt_id, rating")
        .in("prompt_id", ids)
        .limit(5000)
    : { data: [] };
  const stats = new Map<string, { count: number; total: number }>();
  for (const response of responses ?? []) {
    const current = stats.get(response.prompt_id) ?? { count: 0, total: 0 };
    current.count += 1;
    current.total += Number(response.rating ?? 0);
    stats.set(response.prompt_id, current);
  }
  return {
    items: (prompts ?? []).map((prompt: { id: string }) => {
      const stat = stats.get(prompt.id) ?? { count: 0, total: 0 };
      return {
        ...prompt,
        response_count: stat.count,
        average_rating: stat.count ? stat.total / stat.count : null,
      };
    }),
    error: null,
  };
});

const FeedbackPromptResponsesInput = z.object({ prompt_id: z.string().uuid() });

export const adminListFeedbackPromptResponses = createServerFn({ method: "GET" })
  .inputValidator((input) => FeedbackPromptResponsesInput.parse(input))
  .handler(async ({ data }) => {
    await assertAdmin("ads:read");
    await recordAdminAction("adminListFeedbackPromptResponses", "ads:read");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: responses, error } = await (supabaseAdmin as any)
      .from("feedback_prompt_responses")
      .select("id, prompt_id, user_id, rating, comment, created_at")
      .eq("prompt_id", data.prompt_id)
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) return { items: [], error: userErrorMessage(error) };
    const userIds = Array.from(
      new Set<string>((responses ?? []).map((item: { user_id: string }) => item.user_id)),
    );
    const { data: profiles } = userIds.length
      ? await supabaseAdmin.from("profiles").select("id, username").in("id", userIds).limit(500)
      : { data: [] };
    const usernames = new Map((profiles ?? []).map((profile) => [profile.id, profile.username]));
    return {
      items: (responses ?? []).map((item: { user_id: string }) => ({
        ...item,
        username: usernames.get(item.user_id) ?? null,
      })),
      error: null,
    };
  });

const FeedbackPromptDeleteInput = z.object({ id: z.string().uuid() });

export const adminDeleteFeedbackPrompt = createServerFn({ method: "POST" })
  .inputValidator((input) => FeedbackPromptDeleteInput.parse(input))
  .handler(async ({ data }) => {
    await assertAdmin("ads:write");
    await recordAdminAction("adminDeleteFeedbackPrompt", "ads:write");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await (supabaseAdmin as any)
      .from("feedback_prompt_responses")
      .delete()
      .eq("prompt_id", data.id);
    const { error } = await (supabaseAdmin as any)
      .from("feedback_prompts")
      .delete()
      .eq("id", data.id);
    if (error) return { ok: false as const, error: userErrorMessage(error) };
    return { ok: true as const };
  });

export const adminUpsertFeedbackPrompt = createServerFn({ method: "POST" })
  .inputValidator((input) => FeedbackPromptInput.parse(input))
  .handler(async ({ data }) => {
    await assertAdmin("ads:write");
    await recordAdminAction("adminUpsertFeedbackPrompt", "ads:write");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const unitMs: Record<string, number> = {
      minutes: 60 * 1000,
      hours: 60 * 60 * 1000,
      days: 24 * 60 * 60 * 1000,
      weeks: 7 * 24 * 60 * 60 * 1000,
      months: 30 * 24 * 60 * 60 * 1000,
    };
    const customDurationMs =
      data.duration === "custom" && data.custom_duration_value && data.custom_duration_unit
        ? data.custom_duration_value * unitMs[data.custom_duration_unit]
        : null;
    if (data.duration === "custom" && !customDurationMs) {
      return { ok: false as const, error: "Choose a valid custom duration." };
    }
    const expiresAt =
      data.active && data.duration !== "forever"
        ? new Date(
            Date.now() +
              (customDurationMs ??
                (data.duration === "1h"
                  ? 60 * 60 * 1000
                  : data.duration === "7d"
                    ? 7 * 24 * 60 * 60 * 1000
                    : 14 * 24 * 60 * 60 * 1000)),
          ).toISOString()
        : null;
    if (data.active) {
      const { error: deactivateError } = await (supabaseAdmin as any)
        .from("feedback_prompts")
        .update({ active: false })
        .neq("id", data.id ?? "00000000-0000-0000-0000-000000000000");
      if (deactivateError) return { ok: false as const, error: userErrorMessage(deactivateError) };
    }
    const payload = {
      title: data.title,
      body: data.body,
      button_label: data.button_label,
      active: data.active,
      expires_at: expiresAt,
      updated_at: new Date().toISOString(),
    };
    const result = data.id
      ? await (supabaseAdmin as any)
          .from("feedback_prompts")
          .update(payload)
          .eq("id", data.id)
          .select("id, title, body, button_label, active, expires_at, updated_at")
          .maybeSingle()
      : await (supabaseAdmin as any)
          .from("feedback_prompts")
          .insert(payload)
          .select("id, title, body, button_label, active, expires_at, updated_at")
          .single();
    if (result.error || !result.data) {
      if (result.error?.code !== "42703") {
        return {
          ok: false as const,
          error: result.error ? userErrorMessage(result.error) : "Prompt not found.",
        };
      }
      const legacyPayload = {
        title: data.title,
        body: data.body,
        button_label: data.button_label,
        active: data.active,
        updated_at: new Date().toISOString(),
      };
      const legacyResult = data.id
        ? await (supabaseAdmin as any)
            .from("feedback_prompts")
            .update(legacyPayload)
            .eq("id", data.id)
            .select("id, title, body, button_label, active, updated_at")
            .maybeSingle()
        : await (supabaseAdmin as any)
            .from("feedback_prompts")
            .insert(legacyPayload)
            .select("id, title, body, button_label, active, updated_at")
            .single();
      if (legacyResult.error || !legacyResult.data) {
        return {
          ok: false as const,
          error: legacyResult.error ? userErrorMessage(legacyResult.error) : "Prompt not found.",
        };
      }
      return { ok: true as const, item: { ...legacyResult.data, expires_at: null } };
    }
    return { ok: true as const, item: result.data };
  });

// ---------- Research API access requests ----------
const ApiAccessRequestStatus = z.enum(["pending", "reviewing", "approved", "waitlist", "declined"]);
const ApiAccessRequestUpdateInput = z.object({
  id: z.string().uuid(),
  status: ApiAccessRequestStatus,
  admin_note: z.string().trim().max(2000).optional().or(z.literal("")),
});

export const adminListApiAccessRequests = createServerFn({ method: "GET" }).handler(async () => {
  await assertAdmin("api:read");
  await recordAdminAction("adminListApiAccessRequests", "api:read");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await (supabaseAdmin as any)
    .from("api_access_requests")
    .select(
      "id, applicant_name, email, contact, organization, use_case, requested_scopes, expected_volume, status, admin_note, reviewed_at, created_at, updated_at, retry_after",
    )
    .in("status", ["pending", "reviewing"])
    .order("created_at", { ascending: false })
    .limit(200);
  return { items: data ?? [], error: error ? userErrorMessage(error) : null };
});

export const adminUpdateApiAccessRequest = createServerFn({ method: "POST" })
  .inputValidator((input) => ApiAccessRequestUpdateInput.parse(input))
  .handler(async ({ data }) => {
    await assertAdmin("api:write");
    await recordAdminAction("adminUpdateApiAccessRequest", "api:write");
    if (!RESEARCH_API_AVAILABLE) return { ok: false as const, error: RESEARCH_API_PAUSE_MESSAGE };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: item, error } = await (supabaseAdmin as any)
      .from("api_access_requests")
      .update({
        status: data.status,
        admin_note: data.admin_note?.trim() || null,
        reviewed_at: data.status === "pending" ? null : new Date().toISOString(),
        retry_after:
          data.status === "declined" || data.status === "waitlist"
            ? new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString()
            : null,
        application_notice_seen_at: null,
      })
      .eq("id", data.id)
      .select("id, status, admin_note, reviewed_at, updated_at, user_id")
      .maybeSingle();
    if (error || !item)
      return { ok: false as const, error: error ? userErrorMessage(error) : "Request not found." };

    if (item.status === "approved" && !item.user_id) {
      // Applied without an account: nothing to issue until the applicant signs in with their email.
      return { ok: true as const, item, access: { ready: false as const } };
    }
    if (item.status === "approved") {
      const { issueApiKeyForApprovedRequest } = await import("@/lib/api/api-access.functions");
      const access = await issueApiKeyForApprovedRequest(item.id);
      if (!access.ok) return { ok: false as const, error: access.error };
      return {
        ok: true as const,
        item,
        access: { ready: true as const, created: access.created },
      };
    }

    if (["declined", "waitlist"].includes(item.status)) {
      await (supabaseAdmin as any)
        .from("api_keys")
        .update({ revoked_at: new Date().toISOString() })
        .eq("request_id", item.id)
        .is("revoked_at", null);
    }
    return { ok: true as const, item, access: { ready: false as const } };
  });

export const adminListApiKeys = createServerFn({ method: "GET" }).handler(async () => {
  await assertAdmin("api:read");
  await recordAdminAction("adminListApiKeys", "api:read");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await (supabaseAdmin as any)
    .from("api_keys")
    .select(
      "id, request_id, name, applicant_name, email, organization, key_prefix, scopes, rate_plan, created_at, last_used_at, expires_at, revoked_at",
    )
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) return { items: [], error: userErrorMessage(error) };
  const keys = (data ?? []) as Array<{ id: string }>;
  const usageByKey = new Map<
    string,
    {
      request_count: number;
      success_count: number;
      error_count: number;
      rows_returned: number;
      last_request_at: string | null;
    }
  >();
  if (keys.length) {
    const { data: logs } = await (supabaseAdmin as any)
      .from("api_request_logs")
      .select("api_key_id, status_code, rows_returned, created_at")
      .in(
        "api_key_id",
        keys.map((key) => key.id),
      )
      .order("created_at", { ascending: false })
      .limit(10_000);
    for (const log of (logs ?? []) as Array<{
      api_key_id: string;
      status_code: number;
      rows_returned: number | null;
      created_at: string;
    }>) {
      const current = usageByKey.get(log.api_key_id) ?? {
        request_count: 0,
        success_count: 0,
        error_count: 0,
        rows_returned: 0,
        last_request_at: null,
      };
      current.request_count += 1;
      if (log.status_code >= 200 && log.status_code < 400) current.success_count += 1;
      else current.error_count += 1;
      current.rows_returned += Math.max(0, Number(log.rows_returned ?? 0));
      if (!current.last_request_at) current.last_request_at = log.created_at;
      usageByKey.set(log.api_key_id, current);
    }
  }
  return {
    items: (data ?? []).map((key: { id: string }) => ({
      ...key,
      usage: usageByKey.get(key.id) ?? {
        request_count: 0,
        success_count: 0,
        error_count: 0,
        rows_returned: 0,
        last_request_at: null,
      },
    })),
    error: null,
  };
});

export const adminRevokeApiKey = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data }) => {
    await assertAdmin("api:write");
    await recordAdminAction("adminRevokeApiKey", "api:write");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: item, error } = await (supabaseAdmin as any)
      .from("api_keys")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", data.id)
      .is("revoked_at", null)
      .select("id, revoked_at")
      .maybeSingle();
    if (error || !item)
      return {
        ok: false as const,
        error: error ? userErrorMessage(error) : "Key not found or already revoked.",
      };
    const { recordAdminAudit } = await import("@/lib/admin-rbac.server");
    await recordAdminAudit({
      action: "api_key.revoke",
      permission: "api:write",
      targetType: "api_key",
      targetId: item.id,
    });
    return { ok: true as const, item };
  });

const AdminMemberInput = z.object({
  username: z.string().trim().min(2).max(40),
  permissions: z.array(z.string()).min(1).max(25),
  active: z.boolean().default(true),
});

export const adminListAdminMembers = createServerFn({ method: "GET" }).handler(async () => {
  await assertAdmin("admin:manage");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await (supabaseAdmin as any)
    .from("admin_members")
    .select("user_id, username, permissions, active, created_at, updated_at")
    .order("active", { ascending: false })
    .order("username", { ascending: true })
    .limit(200);
  return { items: data ?? [], error: error ? userErrorMessage(error) : null };
});

export const adminUpsertAdminMember = createServerFn({ method: "POST" })
  .inputValidator((input) => AdminMemberInput.parse(input))
  .handler(async ({ data }) => {
    const actor = await assertAdmin("admin:manage");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { ADMIN_PERMISSIONS, recordAdminAudit } = await import("@/lib/admin-rbac.server");
    const username = data.username.replace(/^@/, "").trim().toLowerCase();
    const permissions = Array.from(new Set(data.permissions));
    const invalid = permissions.filter(
      (permission) => !(ADMIN_PERMISSIONS as readonly string[]).includes(permission),
    );
    if (invalid.length) return { ok: false as const, error: `Unknown permission: ${invalid[0]}` };
    const { data: profile } = await (supabaseAdmin as any)
      .from("profiles")
      .select("id, username")
      .eq("username", username)
      .maybeSingle();
    if (!profile)
      return { ok: false as const, error: "No SameThing. account exists with that username." };
    if (actor.userId === profile.id && !data.active)
      return { ok: false as const, error: "You cannot deactivate your own admin account." };
    const { data: member, error } = await (supabaseAdmin as any)
      .from("admin_members")
      .upsert(
        {
          user_id: profile.id,
          username: profile.username,
          permissions,
          active: data.active,
          created_by: actor.userId,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" },
      )
      .select("user_id, username, permissions, active, created_at, updated_at")
      .single();
    if (error || !member)
      return {
        ok: false as const,
        error: error ? userErrorMessage(error) : "Could not save admin member.",
      };
    await recordAdminAudit({
      action: "admin_member.upsert",
      permission: "admin:manage",
      targetType: "admin_member",
      targetId: member.user_id,
      metadata: {
        username: member.username,
        active: member.active,
        permission_count: permissions.length,
      },
    });
    return { ok: true as const, item: member };
  });

export const adminListAuditLogs = createServerFn({ method: "GET" })
  .inputValidator(
    (input: {
      limit?: number;
      offset?: number;
      action?: string;
      fromDate?: string;
      toDate?: string;
    }) =>
      z
        .object({
          limit: z.number().int().min(1).max(200).default(100),
          offset: z.number().int().min(0).default(0),
          action: z.string().trim().max(120).optional().or(z.literal("")),
          fromDate: z
            .string()
            .regex(/^$|^\d{4}-\d{2}-\d{2}$/)
            .default(""),
          toDate: z
            .string()
            .regex(/^$|^\d{4}-\d{2}-\d{2}$/)
            .default(""),
        })
        .parse(input),
  )
  .handler(async ({ data }) => {
    await assertAdmin("logs:read");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let query = (supabaseAdmin as any)
      .from("admin_audit_logs")
      .select("id, actor_mode, action, permission, target_type, target_id, metadata, created_at", {
        count: "exact",
      })
      .order("created_at", { ascending: false })
      .range(data.offset, data.offset + data.limit - 1);
    if (data.action) query = query.ilike("action", `%${data.action.replace(/[%_]/g, "")}%`);
    if (data.fromDate) query = query.gte("created_at", `${data.fromDate}T00:00:00.000Z`);
    if (data.toDate) query = query.lte("created_at", `${data.toDate}T23:59:59.999Z`);
    const { data: items, count, error } = await query;
    return { items: items ?? [], total: count ?? 0, error: error ? userErrorMessage(error) : null };
  });

// ---------- system messages ----------
export const adminSendSystemMessage = createServerFn({ method: "POST" })
  .inputValidator(
    (i: {
      recipient_username?: string;
      broadcast?: boolean;
      title: string;
      body: string;
      link?: string;
    }) =>
      z
        .object({
          recipient_username: z
            .string()
            .regex(
              /^@(?=[a-z0-9_.]{2,24}$)[a-z0-9_]+(?:\.[a-z0-9_]+)*$/i,
              "Use a username beginning with @.",
            )
            .optional(),
          broadcast: z.boolean().default(false),
          title: z.string().min(1).max(120),
          body: z.string().min(1).max(2000),
          link: z.string().max(500).optional(),
        })
        .parse(i),
  )
  .handler(async ({ data }) => {
    await assertAdmin("messages:write");
    await recordAdminAction("adminSendSystemMessage", "messages:write");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let recipientIds: string[] = [];
    if (data.broadcast) {
      const { data: all } = await supabaseAdmin.from("profiles").select("id");
      recipientIds = (all ?? []).map((p) => p.id);
    } else {
      if (!data.recipient_username) return { ok: false, error: "Username required." };
      const { data: p } = await supabaseAdmin
        .from("profiles")
        .select("id")
        .eq("username", data.recipient_username.trim().slice(1).toLowerCase())
        .maybeSingle();
      if (!p) return { ok: false, error: "User not found." };
      recipientIds = [p.id];
    }
    if (!recipientIds.length) return { ok: false, error: "No recipients." };
    const rows = recipientIds.map((rid) => ({
      recipient_id: rid,
      kind: "system",
      title: data.title,
      body: data.body,
      link: data.link || null,
    }));
    const { error } = await supabaseAdmin.from("system_messages" as never).insert(rows as never);
    if (error) return { ok: false, error: userErrorMessage(error) };
    return { ok: true, count: rows.length };
  });

// ---------- banned words ----------
export const adminListBannedWords = createServerFn({ method: "GET" }).handler(async () => {
  await assertAdmin("content:read");
  await recordAdminAction("adminListBannedWords", "content:read");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin
    .from("banned_words" as never)
    .select("id, word, severity, created_at")
    .order("word");
  return {
    items:
      (data as unknown as Array<{
        id: string;
        word: string;
        severity: string;
        created_at: string;
      }>) ?? [],
  };
});

export const adminAddBannedWord = createServerFn({ method: "POST" })
  .inputValidator((i: { word: string }) =>
    z
      .object({
        word: z.string().min(1).max(60),
      })
      .parse(i),
  )
  .handler(async ({ data }) => {
    await assertAdmin("content:write");
    await recordAdminAction("adminAddBannedWord", "content:write");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("banned_words" as never)
      .insert({ word: data.word.trim().toLowerCase(), severity: "block" } as never);
    if (error) return { ok: false, error: userErrorMessage(error) };
    return { ok: true };
  });

export const adminDeleteBannedWord = createServerFn({ method: "POST" })
  .inputValidator((i: { id: string }) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data }) => {
    await assertAdmin("content:delete");
    await recordAdminAction("adminDeleteBannedWord", "content:delete");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin
      .from("banned_words" as never)
      .delete()
      .eq("id", data.id);
    return { ok: true };
  });
