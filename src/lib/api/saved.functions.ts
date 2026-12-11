/* eslint-disable @typescript-eslint/no-explicit-any -- `thing_saves` is added by a migration newer than the generated Supabase types. */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { effectivePlan } from "@/lib/premium";
import { getVisibilityContext, isVisibleTarget } from "@/lib/content-visibility.server";
import { maskHiddenThingCounts } from "@/lib/thing-count-privacy";

export const MAX_SAVED_THINGS = 500;

const ThingIdInput = z.object({ thing_id: z.string().uuid() });

const SAVED_THING_COLUMNS =
  "id, simplified_text, title, language, tags, is_anonymous, is_open_to_chat, comments_closed, same_count, nah_count, total_votes, similarity_score, comment_count, like_count, hide_likes, hide_votes, is_rare_thing, thing_type, boosted_at, boosted_until, boost_duration_hours, share_palette, share_font, created_at, user_id, visibility";

type SavedThingRow = {
  visibility?: string | null;
  id: string;
  user_id: string | null;
  is_anonymous?: boolean | null;
  hide_likes?: boolean | null;
  hide_votes?: boolean | null;
  like_count?: number | null;
  same_count?: number | null;
  nah_count?: number | null;
  total_votes?: number | null;
  similarity_score?: number | null;
  [key: string]: unknown;
};

export const saveThing = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => ThingIdInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;
    const { data: thing } = await db
      .from("things")
      .select("id, user_id, hidden, safety_flag, deleted_at, visibility")
      .eq("id", data.thing_id)
      .is("deleted_at", null)
      .maybeSingle();
    if (!thing || thing.hidden || thing.safety_flag) {
      return { error: "This Thing is not available to save." };
    }
    const visibility = await getVisibilityContext(context.userId, [
      { type: "thing", id: thing.id, authorId: thing.user_id, audience: thing.visibility },
    ]);
    if (
      !isVisibleTarget(visibility, {
        type: "thing",
        id: thing.id,
        authorId: thing.user_id,
        audience: thing.visibility,
      })
    ) {
      return { error: "This Thing is not available to save." };
    }
    const { count } = await db
      .from("thing_saves")
      .select("thing_id", { count: "exact", head: true })
      .eq("user_id", context.userId);
    if ((count ?? 0) >= MAX_SAVED_THINGS) {
      return {
        error: `MyFavorites is full (${MAX_SAVED_THINGS}). Remove one to add another.`,
      };
    }
    const { error } = await db
      .from("thing_saves")
      .insert({ user_id: context.userId, thing_id: data.thing_id });
    if (error && error.code !== "23505") {
      console.error("saveThing", error);
      return { error: "Could not save this Thing." };
    }
    return { error: null as string | null };
  });

export const unsaveThing = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => ThingIdInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await (supabaseAdmin as any)
      .from("thing_saves")
      .delete()
      .eq("user_id", context.userId)
      .eq("thing_id", data.thing_id);
    if (error) {
      console.error("unsaveThing", error);
      return { error: "Could not remove this Thing from Saved." };
    }
    return { error: null as string | null };
  });

/** Ids only — lets every ThingCard show its bookmark state from one cached request. */
export const getMySavedIds = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await (supabaseAdmin as any)
      .from("thing_saves")
      .select("thing_id")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(MAX_SAVED_THINGS);
    if (error) {
      console.error("getMySavedIds", error);
      return { ids: [] as string[] };
    }
    return { ids: ((data ?? []) as Array<{ thing_id: string }>).map((row) => row.thing_id) };
  });

export const getMySavedThings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;
    const { data: saves, error } = await db
      .from("thing_saves")
      .select("thing_id, created_at")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(MAX_SAVED_THINGS);
    if (error) {
      console.error("getMySavedThings", error);
      return { things: [] as any[] };
    }
    const orderedIds = ((saves ?? []) as Array<{ thing_id: string }>).map((row) => row.thing_id);
    if (orderedIds.length === 0) return { things: [] as any[] };

    const { data: rows } = await db
      .from("things")
      .select(SAVED_THING_COLUMNS)
      .in("id", orderedIds)
      .eq("hidden", false)
      .eq("safety_flag", false)
      .is("deleted_at", null);
    const things = (rows ?? []) as SavedThingRow[];
    const visibility = await getVisibilityContext(
      context.userId,
      things.map((thing) => ({
        type: "thing" as const,
        id: thing.id,
        authorId: thing.user_id,
        audience: thing.visibility,
      })),
    );
    const visible = things.filter((thing) =>
      isVisibleTarget(visibility, {
        type: "thing",
        id: thing.id,
        authorId: thing.user_id,
        audience: thing.visibility,
      }),
    );

    const authorIds = Array.from(
      new Set(visible.filter((t) => !t.is_anonymous && t.user_id).map((t) => t.user_id as string)),
    );
    const { data: profiles } = authorIds.length
      ? await db
          .from("profiles")
          .select("id, username, emoji, avatar_url, plan, premium_until")
          .in("id", authorIds)
      : { data: [] };
    const authors = new Map<string, any>();
    for (const p of (profiles ?? []) as Array<Record<string, any>>) {
      authors.set(p.id, {
        username: p.username,
        emoji: p.emoji,
        avatar_url: p.avatar_url ?? null,
        plan: effectivePlan(p),
      });
    }

    const { data: likes } = await db
      .from("thing_likes")
      .select("thing_id")
      .eq("user_id", context.userId)
      .in(
        "thing_id",
        visible.map((t) => t.id),
      );
    const likedIds = new Set(((likes ?? []) as Array<{ thing_id: string }>).map((l) => l.thing_id));

    const byId = new Map(
      visible.map((thing) => {
        const isMine = thing.user_id === context.userId;
        const masked = thing.is_anonymous ? { ...thing, user_id: null } : thing;
        const result = {
          ...masked,
          is_mine: isMine,
          author: thing.is_anonymous ? null : (authors.get(thing.user_id as string) ?? null),
          liked_by_me: likedIds.has(thing.id),
          like_count: thing.like_count,
        };
        return [thing.id, maskHiddenThingCounts(result)] as const;
      }),
    );
    return {
      things: orderedIds.flatMap((id) => {
        const thing = byId.get(id);
        return thing ? [thing] : [];
      }),
    };
  });
