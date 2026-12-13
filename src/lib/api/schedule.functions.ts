/* eslint-disable @typescript-eslint/no-explicit-any -- `scheduled_things` is newer than the generated Supabase types. */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { scanBannedWords, sendBannedWordWarning } from "@/lib/moderation.server";
import { extractUsernames } from "@/lib/username";

const MAX_PENDING = 10;
const MAX_DAYS_AHEAD = 30;

const ScheduleInput = z.object({
  /** Set when editing an existing scheduled Thing. */
  id: z.string().uuid().optional(),
  raw_text: z.string().min(3).max(1000),
  tags: z.array(z.string().min(1).max(40)).min(1, "Pick at least 1 tag.").max(3),
  is_anonymous: z.boolean(),
  comments_closed: z.boolean(),
  visibility: z.enum(["public", "followers", "private"]),
  comment_audience: z.enum(["everyone", "followers", "author"]).default("everyone"),
  publish_at: z.string().datetime(),
  thing_type: z.enum(["confession", "question"]).nullable(),
});

export const scheduleThing = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => ScheduleInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;
    const { userId } = context;
    const when = new Date(data.publish_at).getTime();
    // Minute precision: the current minute is accepted and publishes on the next run.
    if (when < Math.floor(Date.now() / 60_000) * 60_000)
      return { error: "Pick a time in the future." };
    if (when > Date.now() + MAX_DAYS_AHEAD * 86_400_000) {
      return { error: `You can schedule up to ${MAX_DAYS_AHEAD} days ahead.` };
    }

    const { data: profile } = await db
      .from("profiles")
      .select("muted_until")
      .eq("id", userId)
      .maybeSingle();
    if (profile?.muted_until && new Date(profile.muted_until).getTime() > Date.now()) {
      return { error: "You're temporarily muted." };
    }

    const { data: pending, error: readError } = await db
      .from("scheduled_things")
      .select("id, publish_at")
      .eq("user_id", userId)
      .is("failed_reason", null);
    if (readError) return { error: "Could not schedule your Thing." };
    const { id, ...fields } = data;
    const others = pending.filter((row: { id: string }) => row.id !== id);
    if (others.length >= MAX_PENDING) {
      return { error: `You can have ${MAX_PENDING} scheduled Things at a time.` };
    }
    const day = data.publish_at.slice(0, 10);
    const sameDay = others.filter(
      (row: { publish_at: string }) => new Date(row.publish_at).toISOString().slice(0, 10) === day,
    );
    if (sameDay.length >= 3) return { error: "That day already has 3 scheduled Things." };

    const usernames = extractUsernames(data.raw_text);
    if (usernames.length) {
      const { data: users } = await db
        .from("profiles")
        .select("id, username, allow_mentions")
        .in("username", usernames);
      const blocked = (users ?? []).find(
        (u: { id: string; allow_mentions?: boolean }) =>
          u.allow_mentions === false && u.id !== userId,
      );
      if (blocked) return { error: `@${blocked.username} doesn't accept mentions.` };
    }

    const hits = await scanBannedWords(data.raw_text);
    if (hits.length) {
      await sendBannedWordWarning(userId, hits, "thing");
      return { error: "Your post contains forbidden words." };
    }

    const text = data.raw_text.trim();
    const title = text.length <= 80 ? text : text.split(/\s+/).slice(0, 8).join(" ").slice(0, 80);
    if (id) {
      const { data: updated, error: updateError } = await db
        .from("scheduled_things")
        .update({ ...fields, title, failed_reason: null })
        .eq("id", id)
        .eq("user_id", userId)
        .select("id");
      if (updateError) return { error: "Could not save your changes." };
      if (!updated?.length) return { error: "This Thing was already posted or removed." };
      return { error: null as string | null };
    }
    const { error } = await db
      .from("scheduled_things")
      .insert({ ...fields, title, user_id: userId });
    if (error) {
      console.error("scheduleThing", error);
      return { error: "Could not schedule your Thing." };
    }
    return { error: null as string | null };
  });

export type ScheduledItem = {
  id: string;
  raw_text: string;
  publish_at: string;
  failed_reason: string | null;
  tags: string[];
  is_anonymous: boolean;
  comments_closed: boolean;
  visibility: "public" | "followers" | "private";
  comment_audience?: "everyone" | "followers" | "author";
  thing_type: "confession" | "question" | null;
};

export const getScheduledThings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await (supabaseAdmin as any)
      .from("scheduled_things")
      .select(
        "id, raw_text, publish_at, failed_reason, tags, is_anonymous, comments_closed, visibility, comment_audience, thing_type",
      )
      .eq("user_id", context.userId)
      .order("publish_at", { ascending: true })
      .limit(50);
    return {
      items: (data ?? []) as ScheduledItem[],
    };
  });

export const cancelScheduledThing = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await (supabaseAdmin as any)
      .from("scheduled_things")
      .delete()
      .eq("id", data.id)
      .eq("user_id", context.userId);
    return { error: error ? "Could not cancel." : (null as string | null) };
  });
