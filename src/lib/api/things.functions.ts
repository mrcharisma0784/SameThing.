import { createServerFn } from "@tanstack/react-start";
/* eslint-disable @typescript-eslint/no-explicit-any -- Supabase RPC responses use generated schema types outside this source snapshot. */
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { scanBannedWords, sendBannedWordWarning } from "@/lib/moderation.server";
import { getVisibilityContext, isVisibleTarget } from "@/lib/content-visibility.server";
import { maskHiddenThingCounts } from "@/lib/thing-count-privacy";
import { BOOST_CREDIT_COSTS } from "@/lib/api/credits.functions";
import {
  checkInteractionCooldown,
  getCommentCooldown,
  getQuotaUsage,
  markComment,
  markInteraction,
} from "@/lib/anti-spam.server";
import { USERNAME_HINT, USERNAME_REGEX, extractUsernames } from "@/lib/username";
import { PLAN_LIMITS } from "@/lib/plan-limits";
import { effectivePlan } from "@/lib/premium";
import { UserFacingError, userErrorMessage } from "@/lib/user-errors";
import { isMissingPostgresColumn } from "@/lib/db-errors";
const MAX_RAW = 1000;
const MAX_TITLE = 80;

async function getVisibleThing(viewerId: string, thingId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: thing } = await supabaseAdmin
    .from("things")
    .select("id, user_id, hidden, safety_flag, comments_closed, deleted_at, visibility")
    .eq("id", thingId)
    .is("deleted_at", null)
    .maybeSingle();
  if (!thing || thing.hidden || thing.safety_flag) return null;
  const visibility = await getVisibilityContext(viewerId, [
    { type: "thing", id: thing.id, authorId: thing.user_id, audience: thing.visibility },
  ]);
  return isVisibleTarget(visibility, {
    type: "thing",
    id: thing.id,
    authorId: thing.user_id,
    audience: thing.visibility,
  })
    ? thing
    : null;
}

async function getVoteSnapshot(thingId: string, viewerId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await (supabaseAdmin as any)
    .from("things")
    .select("id, user_id, same_count, nah_count, total_votes, similarity_score, hide_votes")
    .eq("id", thingId)
    .maybeSingle();
  if (error || !data) return null;
  return maskHiddenThingCounts({ ...data, is_mine: data.user_id === viewerId });
}

const ShareThingInput = z.object({ thing_id: z.string().uuid() });

export const recordThingShare = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => ShareThingInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const thing = await getVisibleThing(context.userId, data.thing_id);
    if (!thing) return { ok: false as const, error: "Thing not found." };
    const interaction = await checkInteractionCooldown(supabaseAdmin, context.userId);
    if (!interaction.ok) return { ok: false as const, error: interaction.error };
    const { error } = await (supabaseAdmin as any)
      .from("thing_shares")
      .upsert(
        { thing_id: data.thing_id, user_id: context.userId },
        { onConflict: "thing_id,user_id" },
      );
    if (error) return { ok: false as const, error: "Share signal could not be recorded." };
    await markInteraction(supabaseAdmin, context.userId);
    return { ok: true as const };
  });

const DropInput = z.object({
  raw_text: z.string().min(3).max(MAX_RAW),
  tags: z.array(z.string().min(1).max(40)).min(1, "Pick at least 1 tag.").max(3, "Up to 3 tags."),
  is_anonymous: z.boolean().default(false),
  comments_closed: z.boolean().default(false),
  visibility: z.enum(["public", "followers", "private"]).default("public"),
  comment_audience: z.enum(["everyone", "followers", "author"]).default("everyone"),
  // One random id per post attempt. A retry with the same id returns the stored Thing.
  client_request_id: z.string().uuid().optional(),
  thing_type: z.enum(["confession", "question"]).nullable().optional(),
});

async function checkMentionsAllowed(
  text: string,
  authorId: string,
): Promise<{ ok: true } | { ok: false; blocked: string[] }> {
  const usernames = extractUsernames(text);
  if (!usernames.length) return { ok: true };
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: users } = await supabaseAdmin
    .from("profiles")
    .select("id, username, allow_mentions")
    .in("username", usernames);
  const blocked = (
    (users as unknown as Array<{ id: string; username: string; allow_mentions?: boolean }>) ?? []
  )
    .filter((u) => u.allow_mentions === false && u.id !== authorId)
    .map((u) => u.username);
  return blocked.length ? { ok: false, blocked } : { ok: true };
}

async function persistMentions(
  text: string,
  opts: { authorId: string; thingId: string; commentId: string | null },
) {
  const usernames = extractUsernames(text);
  if (!usernames.length) return;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: users } = await supabaseAdmin
    .from("profiles")
    .select("id, username, allow_mentions")
    .in("username", usernames);
  const rows = (
    (users as unknown as Array<{ id: string; username: string; allow_mentions?: boolean }>) ?? []
  )
    .filter((u) => u.allow_mentions !== false && u.id !== opts.authorId)
    .map((u) => ({
      comment_id: opts.commentId,
      thing_id: opts.thingId,
      mentioned_user_id: u.id,
      author_user_id: opts.authorId,
    }));
  if (rows.length) {
    await supabaseAdmin.from("mentions" as never).insert(rows as never);
  }
}

export const dropThing = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => DropInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    // Safe retry: if an earlier attempt with this id already stored the Thing (for example the
    // response was lost), return it instead of running cooldown/limit checks or posting twice.
    if (data.client_request_id) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: already } = await supabaseAdmin
        .from("things")
        .select("*")
        .eq("user_id", userId)
        .eq("client_request_id" as never, data.client_request_id as never)
        .maybeSingle();
      if (already) return { error: null as string | null, thing: already };
    }

    const { data: prof } = await supabase
      .from("profiles")
      .select("last_post_at, language, muted_until, warnings_count, messages_open")
      .eq("id", userId)
      .maybeSingle();

    if (prof?.muted_until && new Date(prof.muted_until).getTime() > Date.now()) {
      const mins = Math.ceil((new Date(prof.muted_until).getTime() - Date.now()) / 60000);
      return { error: `You're temporarily muted (${mins}m left).` as string, thing: null };
    }

    const { supabaseAdmin: quotaDb } = await import("@/integrations/supabase/client.server");
    const { data: planRow } = await quotaDb
      .from("profiles")
      .select("plan, premium_until" as "plan")
      .eq("id", userId)
      .maybeSingle();
    const limits = PLAN_LIMITS[effectivePlan(planRow)];

    if (prof?.last_post_at) {
      const diff = (Date.now() - new Date(prof.last_post_at).getTime()) / 1000;
      if (diff < limits.thingCooldownSeconds) {
        const wait = Math.ceil(limits.thingCooldownSeconds - diff);
        return { error: `Slow down. Try again in ${wait}s.` as string, thing: null };
      }
    }

    const usage = await getQuotaUsage(quotaDb, userId, "thing");
    if (!usage) {
      return { error: "Could not verify today's posting limit. Please try again.", thing: null };
    }
    if (usage.count >= limits.thingsPerDay) {
      return {
        error: `You have reached today's limit of ${limits.thingsPerDay} Things. You can post again after the UTC day resets.`,
        thing: null,
      };
    }

    const mc = await checkMentionsAllowed(data.raw_text, userId);
    if (!mc.ok) {
      return {
        error: `@${mc.blocked[0]} doesn't accept mentions. Remove it to post.`,
        thing: null,
      };
    }

    const bwHits = await scanBannedWords(data.raw_text);
    if (bwHits.length > 0) {
      await sendBannedWordWarning(userId, bwHits, "thing");
      return {
        error: `Your post contains forbidden word(s): ${bwHits.map((h) => `"${h.word}"`).join(", ")}.`,
        thing: null,
      };
    }

    const simplified_text = data.raw_text.trim();
    const language = prof?.language || "en";

    const title =
      simplified_text.length <= MAX_TITLE
        ? simplified_text
        : simplified_text.split(/\s+/).slice(0, 8).join(" ").slice(0, MAX_TITLE);

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: inserted, error: insErr } = await supabaseAdmin
      .from("things")
      .insert({
        user_id: userId,
        raw_text: data.raw_text,
        simplified_text,
        title,
        language,
        tags: data.tags,
        is_anonymous: data.is_anonymous,
        is_open_to_chat: prof?.messages_open ?? false,
        comments_closed: data.comments_closed,
        visibility: data.visibility,
        ...(data.comment_audience !== "everyone"
          ? { comment_audience: data.comment_audience }
          : {}),
        ...(data.thing_type ? { thing_type: data.thing_type } : {}),
        safety_flag: false,
        hidden: false,
        ...(data.client_request_id ? { client_request_id: data.client_request_id } : {}),
      } as never)
      .select("*")
      .single();

    if (insErr?.code === "23505" && data.client_request_id) {
      // Two identical attempts raced; the other one won. Return its Thing.
      const { data: winner } = await supabaseAdmin
        .from("things")
        .select("*")
        .eq("user_id", userId)
        .eq("client_request_id" as never, data.client_request_id as never)
        .maybeSingle();
      if (winner) return { error: null as string | null, thing: winner };
    }

    if (insErr?.message.includes("thing_daily_limit")) {
      return { error: "You have reached today's posting limit.", thing: null };
    }

    if (insErr) {
      console.error("insert thing error", insErr);
      return { error: "Could not save your thing.", thing: null };
    }

    await supabaseAdmin
      .from("profiles")
      .update({ last_post_at: new Date().toISOString() })
      .eq("id", userId);

    try {
      await persistMentions(data.raw_text, {
        authorId: userId,
        thingId: inserted.id,
        commentId: null,
      });
    } catch (e) {
      console.error("thing mention persist failed", e);
    }

    return { error: null as string | null, thing: inserted };
  });

// ---- Vote --------------------------------------------------------
const VoteInput = z.object({
  thing_id: z.string().uuid(),
  vote_type: z.enum(["same", "nah"]),
});

export const voteOnThing = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => VoteInput.parse(i))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    const owner = await getVisibleThing(userId, data.thing_id);
    if (!owner) {
      return { error: "This Thing is not available.", thing: null };
    }
    if (owner.user_id === userId) {
      return { error: "You can't vote on your own thing." as string | null, thing: null };
    }

    // Safe retry: if this exact vote is already stored (e.g. the first response was lost),
    // answer with the current counts instead of hitting the cooldown or writing again.
    const { data: existingVote } = await supabase
      .from("votes")
      .select("vote_type")
      .eq("thing_id", data.thing_id)
      .eq("user_id", userId)
      .maybeSingle();
    if (existingVote?.vote_type === data.vote_type) {
      const current = await getVoteSnapshot(data.thing_id, userId);
      return { error: null as string | null, thing: current };
    }

    // The cooldown column on profiles is not readable/writable with the user's own client,
    // so it is checked and stamped with the server client (like every other interaction).
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const interaction = await checkInteractionCooldown(supabaseAdmin, userId);
    if (!interaction.ok) return { error: interaction.error, thing: null };

    const { error } = await supabase
      .from("votes")
      .upsert(
        { thing_id: data.thing_id, user_id: userId, vote_type: data.vote_type },
        { onConflict: "thing_id,user_id" },
      );
    if (error) {
      console.error("vote error", error);
      return { error: userErrorMessage(error, "vote") as string | null, thing: null };
    }

    const thing = await getVoteSnapshot(data.thing_id, userId);
    await markInteraction(supabaseAdmin, userId);

    return { error: null as string | null, thing };
  });

// ---- Thing likes --------------------------------------------------
const ThingIdInput = z.object({ thing_id: z.string().uuid() });
const ThingLikeIdInput = z.object({ id: z.string().uuid() });

export const likeThing = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => ThingIdInput.parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin;
    const target = await getVisibleThing(context.userId, data.thing_id);
    if (!target) {
      return { error: "This Thing is not available to like." };
    }
    const interaction = await checkInteractionCooldown(db, context.userId);
    if (!interaction.ok) return { error: interaction.error };
    const { error } = await db.from("thing_likes").insert({
      thing_id: data.thing_id,
      user_id: context.userId,
    });
    if (error && error.code !== "23505") {
      console.error("likeThing", error);
      return { error: "Could not like Thing." };
    }
    await markInteraction(db, context.userId);
    return { error: null as string | null };
  });

export const unlikeThing = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => ThingLikeIdInput.parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("thing_likes")
      .delete()
      .eq("thing_id", data.id)
      .eq("user_id", context.userId);
    if (error) {
      console.error("unlikeThing", error);
      return { error: "Could not unlike Thing." };
    }
    return { error: null as string | null };
  });

// ---- Comment -----------------------------------------------------
const CommentInput = z.object({
  thing_id: z.string().uuid(),
  text: z.string().min(1).max(500),
  is_anonymous: z.boolean().default(true),
  parent_id: z.string().uuid().nullable().optional(),
});

export const addComment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => CommentInput.parse(i))
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const t = await getVisibleThing(userId, data.thing_id);
    if (!t) {
      return { error: "This Thing is not available.", comment: null };
    }
    if (t.comments_closed) {
      return { error: "Comments are closed on this thing.", comment: null };
    }
    if (t.user_id !== userId) {
      // Queried on its own so other actions keep working before the migration is applied.
      const { data: row } = await supabaseAdmin
        .from("things")
        .select("comment_audience" as "id")
        .eq("id", data.thing_id)
        .maybeSingle();
      const audience = (row as { comment_audience?: string } | null)?.comment_audience;
      if (audience === "author") {
        return { error: "Only the author can comment on this Thing.", comment: null };
      }
      if (audience === "followers") {
        const { data: follow } = await (supabaseAdmin as any)
          .from("follows")
          .select("follower_id")
          .eq("follower_id", userId)
          .eq("followed_id", t.user_id)
          .maybeSingle();
        if (!follow) {
          return { error: "Only followers can comment on this Thing.", comment: null };
        }
      }
    }

    const commentCooldown = await getCommentCooldown(supabaseAdmin, userId);
    if (!commentCooldown.ok) return { error: commentCooldown.error, comment: null };

    const mc = await checkMentionsAllowed(data.text, userId);
    if (!mc.ok) {
      return {
        error: `@${mc.blocked[0]} doesn't accept mentions. Remove it to send.`,
        comment: null,
      };
    }

    const bwHits = await scanBannedWords(data.text);
    if (bwHits.some((h) => h.severity === "block")) {
      await sendBannedWordWarning(userId, bwHits, "comment");
      return {
        error: `Your comment contains forbidden word(s): ${bwHits.map((h) => `"${h.word}"`).join(", ")}.`,
        comment: null,
      };
    }

    const { data: inserted, error } = await supabaseAdmin
      .from("comments")
      .insert({
        thing_id: data.thing_id,
        user_id: userId,
        text: data.text,
        is_anonymous: data.is_anonymous,
        parent_id: data.parent_id ?? null,
      })
      .select("*")
      .single();

    if (error) {
      console.error("comment error", error);
      return { error: userErrorMessage(error, "comment"), comment: null };
    }

    try {
      await persistMentions(data.text, {
        authorId: userId,
        thingId: data.thing_id,
        commentId: inserted.id,
      });
    } catch (e) {
      console.error("comment mention persist failed", e);
    }

    await markComment(supabaseAdmin, userId);

    if (bwHits.length) {
      try {
        await sendBannedWordWarning(userId, bwHits, "comment");
      } catch (e) {
        console.error("bw warn", e);
      }
    }

    return { error: null as string | null, comment: inserted };
  });

// ---- Report ------------------------------------------------------
const ReportInput = z.object({
  target_type: z.enum(["thing", "quote", "comment", "user"]),
  target_id: z.string().uuid(),
  reason: z.string().min(1).max(60),
});

export const reportTarget = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => ReportInput.parse(i))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase.from("reports").insert({ ...data, reporter_id: userId });
    if (error && !String(error.message).includes("duplicate")) {
      return { error: "Could not file report." };
    }
    return { error: null as string | null };
  });

// ---- Pin/Unpin comment (thing owner only) ------------------------
const PinInput = z.object({
  comment_id: z.string().uuid(),
  pin: z.boolean(),
});

export const pinComment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => PinInput.parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: c } = await supabaseAdmin
      .from("comments")
      .select("thing_id")
      .eq("id", data.comment_id)
      .maybeSingle();
    if (!c) return { error: "Comment not found." };
    if (!c.thing_id) return { error: "Only Thing comments can be pinned." };
    const { data: t } = await supabaseAdmin
      .from("things")
      .select("user_id")
      .eq("id", c.thing_id)
      .maybeSingle();
    if (!t || t.user_id !== context.userId) return { error: "Only the thing owner can pin." };
    const { error } = await supabaseAdmin
      .from("comments")
      .update({ pinned_at: data.pin ? new Date().toISOString() : null })
      .eq("id", data.comment_id);
    if (error) return { error: "Could not update pin." };
    return { error: null as string | null };
  });

// ---- Onboarding update -------------------------------------------
const OnboardInput = z.object({
  username: z.string().min(2).max(24).regex(USERNAME_REGEX, `Use ${USERNAME_HINT}`),
  emoji: z.string().min(1).max(4),
  language: z.enum(["en", "tr"]),
});

export const completeOnboarding = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => OnboardInput.parse(i))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("profiles")
      .update({
        username: data.username,
        emoji: data.emoji,
        language: data.language,
        onboarded_at: new Date().toISOString(),
      })
      .eq("id", context.userId);
    if (error) {
      if (String(error.message).toLowerCase().includes("unique")) {
        return { error: "That username is taken." };
      }
      return { error: "Could not save profile." };
    }
    return { error: null as string | null };
  });

// ---- Comment edit/delete ------------------------------------------
const CommentEditInput = z.object({
  id: z.string().uuid(),
  text: z.string().trim().min(1).max(500),
});
const CommentIdInput = z.object({ id: z.string().uuid() });

export const updateComment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => CommentEditInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: existing } = await supabaseAdmin
      .from("comments")
      .select("id, user_id, thing_id, quote_id")
      .eq("id", data.id)
      .maybeSingle();
    if (!existing || existing.user_id !== context.userId)
      return { error: "You can only edit your own comment." };

    const mentionCheck = await checkMentionsAllowed(data.text, context.userId);
    if (!mentionCheck.ok)
      return { error: `@${mentionCheck.blocked[0]} doesn't accept mentions. Remove it to save.` };
    const banned = await scanBannedWords(data.text);
    if (banned.some((hit) => hit.severity === "block")) {
      return {
        error: `Your comment contains forbidden word(s): ${banned.map((hit) => `"${hit.word}"`).join(", ")}.`,
      };
    }

    const { data: updated, error } = await supabaseAdmin
      .from("comments")
      .update({ text: data.text, edited_at: new Date().toISOString() })
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .select("id, text, edited_at")
      .maybeSingle();
    if (error || !updated) return { error: "Could not update your comment." };

    await supabaseAdmin
      .from("mentions" as never)
      .delete()
      .eq("comment_id", data.id);
    if (existing.thing_id) {
      try {
        await persistMentions(data.text, {
          authorId: context.userId,
          thingId: existing.thing_id,
          commentId: data.id,
        });
      } catch (error) {
        console.error("edited comment mention persist failed", error);
      }
    }
    return { error: null as string | null, comment: updated };
  });

export const deleteComment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => CommentIdInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: deleted, error } = await supabaseAdmin
      .from("comments")
      .delete()
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .select("id")
      .maybeSingle();
    if (error || !deleted) return { error: "Could not delete your comment." };
    await supabaseAdmin
      .from("mentions" as never)
      .delete()
      .eq("comment_id", data.id);
    return { error: null as string | null };
  });

// ---- Thing owner actions ------------------------------------------
const ThingOwnerUpdateInput = z.object({
  id: z.string().uuid(),
  is_anonymous: z.boolean().optional(),
  comments_closed: z.boolean().optional(),
  hide_likes: z.boolean().optional(),
  hide_votes: z.boolean().optional(),
  visibility: z.enum(["public", "followers", "private"]).optional(),
  comment_audience: z.enum(["everyone", "followers", "author"]).optional(),
});
const ThingBoostInput = z.object({
  id: z.string().uuid(),
  duration_hours: z.union([z.literal(6), z.literal(24), z.literal(72)]),
});

/** The owner's current choice, read on demand so feed queries stay unchanged. */
export const getCommentAudience = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error } = await supabaseAdmin
      .from("things")
      .select("comment_audience" as "id")
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .maybeSingle();
    const value = (row as { comment_audience?: "everyone" | "followers" | "author" } | null)
      ?.comment_audience;
    return { audience: error ? null : (value ?? null) };
  });

export const updateThing = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => ThingOwnerUpdateInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const update: Record<string, boolean | string> = {};
    if (data.is_anonymous !== undefined) update.is_anonymous = data.is_anonymous;
    if (data.comments_closed !== undefined) update.comments_closed = data.comments_closed;
    if (data.hide_likes !== undefined) update.hide_likes = data.hide_likes;
    if (data.hide_votes !== undefined) update.hide_votes = data.hide_votes;
    if (data.visibility !== undefined) update.visibility = data.visibility;
    if (data.comment_audience !== undefined) update.comment_audience = data.comment_audience;
    if (Object.keys(update).length === 0) return { error: "Nothing to update." };
    const { data: row, error } = await supabaseAdmin
      .from("things")
      .update(update as never)
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .select("id, is_anonymous, comments_closed, hide_likes, hide_votes, visibility")
      .maybeSingle();
    if (error || !row) return { error: "Could not update your Thing." };
    // An anonymous Thing never shows on a profile, so it cannot stay pinned there.
    if (data.is_anonymous === true) await clearPinIfPinned(context.userId, data.id);
    // A Thing only you can see can't be pinned to your public profile either.
    if (data.visibility === "private") await clearPinIfPinned(context.userId, data.id);
    return { error: null as string | null, thing: row };
  });

/** Archived Things can be restored from Settings › My activity for this many days. */
export const ARCHIVE_RETENTION_DAYS = 30;
const ARCHIVE_RETENTION_MS = ARCHIVE_RETENTION_DAYS * 24 * 60 * 60 * 1000;

export const deleteThing = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        id: z.string().uuid(),
        mode: z.enum(["archive", "permanent"]).default("archive"),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;
    if (data.mode === "permanent") {
      // Works for live Things and for ones already sitting in the archive.
      const { data: removed, error } = await db
        .from("things")
        .delete()
        .eq("id", data.id)
        .eq("user_id", context.userId)
        .select("id")
        .maybeSingle();
      if (error || !removed) return { error: "Could not delete your Thing." };
      await clearPinIfPinned(context.userId, data.id);
      return {
        error: null as string | null,
        mode: "permanent" as const,
        thing: { id: removed.id, deleted_at: new Date().toISOString() },
      };
    }
    const { data: updated, error } = await db
      .from("things")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .is("deleted_at", null)
      .select("id, deleted_at")
      .maybeSingle();
    if (error || !updated) return { error: "Could not archive your Thing." };
    await clearPinIfPinned(context.userId, data.id);
    return { error: null as string | null, mode: "archive" as const, thing: updated };
  });

export const restoreThing = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;
    const cutoff = new Date(Date.now() - ARCHIVE_RETENTION_MS).toISOString();
    const { data: restored, error } = await db
      .from("things")
      .update({ deleted_at: null })
      .eq("id", data.id)
      .eq("user_id", context.userId)
      .not("deleted_at", "is", null)
      .is("moderation_removed_at", null)
      .gte("deleted_at", cutoff)
      .select("id, deleted_at")
      .maybeSingle();
    if (error || !restored) return { error: "Could not restore your Thing." };
    return { error: null as string | null, thing: restored };
  });

export const getArchivedThings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;
    const cutoff = new Date(Date.now() - ARCHIVE_RETENTION_MS).toISOString();
    const { data, error } = await db
      .from("things")
      .select(
        "id, title, raw_text, simplified_text, language, tags, is_anonymous, comments_closed, hide_likes, hide_votes, visibility, same_count, nah_count, total_votes, similarity_score, comment_count, like_count, is_rare_thing, thing_type, share_palette, share_font, created_at, deleted_at",
      )
      .eq("user_id", context.userId)
      .not("deleted_at", "is", null)
      .is("moderation_removed_at", null)
      .gte("deleted_at", cutoff)
      .order("deleted_at", { ascending: false })
      .limit(200);
    if (error)
      return {
        error: "Could not load your archive.",
        things: [],
        retentionDays: ARCHIVE_RETENTION_DAYS,
      };
    return {
      error: null as string | null,
      things: (data ?? []) as Array<
        import("@/components/ThingCard").ThingCardData & {
          raw_text: string | null;
          deleted_at: string;
        }
      >,
      retentionDays: ARCHIVE_RETENTION_DAYS,
    };
  });

export const boostThing = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => ThingBoostInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const cost = BOOST_CREDIT_COSTS[data.duration_hours];
    const { data: planRow } = await supabaseAdmin
      .from("profiles")
      .select("plan, premium_until" as "plan")
      .eq("id", context.userId)
      .maybeSingle();
    const limits = PLAN_LIMITS[effectivePlan(planRow)];
    const usage = await getQuotaUsage(supabaseAdmin as any, context.userId, "boost");
    if (!usage) return { error: "Boost could not be completed yet. Please try again." };
    const limitError = `You have used today's ${limits.boostsPerDay} Boosts. They reset with the UTC day.`;
    if (usage.count >= limits.boostsPerDay) return { error: limitError };
    if (usage.lastAt) {
      const wait =
        limits.boostCooldownSeconds - (Date.now() - new Date(usage.lastAt).getTime()) / 1000;
      if (wait > 0) return { error: `Next Boost available in ${Math.ceil(wait / 60)} min.` };
    }
    const { data: result, error } = await (supabaseAdmin as any).rpc("boost_thing_with_credits", {
      _user_id: context.userId,
      _thing_id: data.id,
      _duration_hours: data.duration_hours,
      _cost: cost,
    });
    if (error) {
      // The database trigger rejects a Boost that raced past the checks above.
      if (error.message.includes("boost_daily_limit")) return { error: limitError };
      if (error.message.includes("boost_cooldown")) {
        return { error: "Please wait before your next Boost." };
      }
      console.error("boostThing RPC failed", error);
      return { error: "Boost could not be completed yet. Please try again." };
    }
    const payload = (result ?? {}) as {
      ok?: boolean;
      reason?: string;
      cost?: number;
      credits?: number;
      thing?: {
        id: string;
        boosted_at: string;
        boosted_until: string;
        boost_duration_hours: number;
      };
    };
    if (!payload.ok) {
      if (payload.reason === "insufficient_credits") {
        return { error: `You need ${payload.cost ?? cost} Same Credits for this Boost.` };
      }
      if (payload.reason === "not_owner") return { error: "Only your own Thing can be boosted." };
      if (payload.reason === "profile_not_found")
        return { error: "Your profile could not be loaded." };
      if (payload.reason === "invalid") return { error: "That Boost option is not available." };
      return { error: "Boost could not be completed yet. Please try again." };
    }
    return {
      error: null as string | null,
      cost: payload.cost ?? 0,
      credits: payload.credits ?? 0,
      thing: payload.thing ?? null,
    };
  });

/** Clears the profile pin when it points at this Thing. Best effort: older databases lack the column. */
async function clearPinIfPinned(userId: string, thingId: string) {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await (supabaseAdmin as any)
      .from("profiles")
      .update({ pinned_thing_id: null })
      .eq("id", userId)
      .eq("pinned_thing_id", thingId);
  } catch (error) {
    console.error("clearPinIfPinned", error);
  }
}

export const getMyPinnedThing = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await (supabaseAdmin as any)
      .from("profiles")
      .select("pinned_thing_id")
      .eq("id", context.userId)
      .maybeSingle();
    // Before the pin migration is applied there is simply nothing pinned.
    if (error) return { pinnedThingId: null as string | null };
    return { pinnedThingId: ((data?.pinned_thing_id as string | null) ?? null) as string | null };
  });

export const setPinnedThing = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ thing_id: z.string().uuid().nullable() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;
    if (data.thing_id) {
      const { data: thing, error: thingError } = await db
        .from("things")
        .select("id, user_id, is_anonymous, hidden, deleted_at")
        .eq("id", data.thing_id)
        .maybeSingle();
      if (thingError) throw new Error(thingError.message);
      if (!thing || thing.user_id !== context.userId || thing.deleted_at || thing.hidden) {
        throw new UserFacingError("You can only pin your own Things.");
      }
      if (thing.is_anonymous) {
        throw new UserFacingError("Anonymous Things can't be pinned. Make it public first.");
      }
    }
    const { error } = await db
      .from("profiles")
      .update({ pinned_thing_id: data.thing_id })
      .eq("id", context.userId);
    if (error) {
      if (isMissingPostgresColumn(error, "pinned_thing_id")) {
        throw new UserFacingError("Pinning isn't available yet. Please try again soon.");
      }
      throw new Error(error.message);
    }
    return { ok: true as const, pinnedThingId: data.thing_id };
  });
