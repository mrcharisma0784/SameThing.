/* eslint-disable @typescript-eslint/no-explicit-any -- `content_interests` is added by a migration newer than the generated Supabase types. */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { getVisibilityContext, isVisibleTarget } from "@/lib/content-visibility.server";
import { MAX_INTERESTS, normalizeTopic } from "@/lib/content-interests.server";

const SetInterestInput = z.object({
  kind: z.enum(["interested", "not_interested"]),
  target_type: z.enum(["thing", "quote", "account", "topic"]),
  target_id: z.string().trim().min(1).max(80),
  /**
   * The post the choice was made from. Required for accounts and topics so that an
   * account can only be picked from a post that publicly shows its author.
   */
  via: z.object({ type: z.enum(["thing", "quote"]), id: z.string().uuid() }).optional(),
});

const InterestIdInput = z.object({ id: z.string().uuid() });
const UuidSchema = z.string().uuid();

function snippet(text: string | null | undefined, max = 90) {
  const clean = (text ?? "").replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

const COLUMNS = "id, kind, target_type, target_id, label, created_at";

export const setInterest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => SetInterestInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;
    const userId = context.userId;
    const fail = (error: string) => ({ error, item: null as any });

    let targetId = data.target_id;
    let label = "";

    if (data.target_type === "thing") {
      if (!UuidSchema.safeParse(targetId).success) return fail("That Thing is not available.");
      const { data: thing } = await db
        .from("things")
        .select("id, user_id, simplified_text, hidden, safety_flag, deleted_at")
        .eq("id", targetId)
        .is("deleted_at", null)
        .maybeSingle();
      if (!thing || thing.hidden || thing.safety_flag) return fail("That Thing is not available.");
      if (thing.user_id === userId) return fail("You can't set this on your own Thing.");
      label = snippet(thing.simplified_text);
    } else if (data.target_type === "quote") {
      if (!UuidSchema.safeParse(targetId).success) return fail("That Quote is not available.");
      const { data: quote } = await db
        .from("quotes")
        .select("id, user_id, text, hidden, deleted_at")
        .eq("id", targetId)
        .is("deleted_at", null)
        .maybeSingle();
      if (!quote || quote.hidden) return fail("That Quote is not available.");
      if (quote.user_id === userId) return fail("You can't set this on your own Quote.");
      label = snippet(quote.text);
    } else if (data.target_type === "account") {
      if (!UuidSchema.safeParse(targetId).success || !data.via) {
        return fail("That account is not available.");
      }
      if (targetId === userId) return fail("You can't set this on your own account.");
      const source =
        data.via.type === "thing"
          ? (
              await db
                .from("things")
                .select("user_id, is_anonymous, hidden, safety_flag, deleted_at")
                .eq("id", data.via.id)
                .maybeSingle()
            ).data
          : (
              await db
                .from("quotes")
                .select("user_id, is_anonymous, hidden, deleted_at")
                .eq("id", data.via.id)
                .maybeSingle()
            ).data;
      // Only a currently visible, non-anonymous post may be used to identify its public author.
      if (
        !source ||
        source.is_anonymous ||
        source.hidden ||
        source.deleted_at ||
        (data.via.type === "thing" && source.safety_flag) ||
        source.user_id !== targetId
      ) {
        return fail("That account is not available.");
      }
      const visibility = await getVisibilityContext(userId, [
        { type: data.via.type, id: data.via.id, authorId: source.user_id },
      ]);
      if (
        !isVisibleTarget(visibility, {
          type: data.via.type,
          id: data.via.id,
          authorId: source.user_id,
        })
      ) {
        return fail("That account is not available.");
      }
      const { data: profile } = await db
        .from("profiles")
        .select("username")
        .eq("id", targetId)
        .maybeSingle();
      if (!profile?.username) return fail("That account is not available.");
      label = `@${profile.username}`;
    } else {
      const topic = normalizeTopic(targetId);
      if (!topic || topic.length > 40 || !data.via || data.via.type !== "thing") {
        return fail("That topic is not available.");
      }
      const { data: source } = await db
        .from("things")
        .select("tags, user_id, is_anonymous, hidden, safety_flag, deleted_at")
        .eq("id", data.via.id)
        .maybeSingle();
      if (!source || source.hidden || source.safety_flag || source.deleted_at) {
        return fail("That topic is not available.");
      }
      const visibility = await getVisibilityContext(userId, [
        {
          type: "thing",
          id: data.via.id,
          authorId: source.is_anonymous ? null : source.user_id,
        },
      ]);
      if (
        !isVisibleTarget(visibility, {
          type: "thing",
          id: data.via.id,
          authorId: source.is_anonymous ? null : source.user_id,
        })
      ) {
        return fail("That topic is not available.");
      }
      const tags = ((source?.tags ?? []) as string[]).map(normalizeTopic);
      if (!tags.includes(topic)) return fail("That topic is not available.");
      targetId = topic;
      label = `#${topic}`;
    }

    const { data: existing } = await db
      .from("content_interests")
      .select("id")
      .eq("user_id", userId)
      .eq("target_type", data.target_type)
      .eq("target_id", targetId)
      .maybeSingle();
    if (!existing) {
      const { count } = await db
        .from("content_interests")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId);
      if ((count ?? 0) >= MAX_INTERESTS) {
        return fail(`Your preferences list is full (${MAX_INTERESTS}). Remove one to add another.`);
      }
    }

    const { data: row, error } = await db
      .from("content_interests")
      .upsert(
        {
          user_id: userId,
          kind: data.kind,
          target_type: data.target_type,
          target_id: targetId,
          label,
        },
        { onConflict: "user_id,target_type,target_id" },
      )
      .select(COLUMNS)
      .single();
    if (error) {
      console.error("setInterest", error);
      return fail("Could not save your preference.");
    }
    return { error: null as string | null, item: row as any };
  });

export const removeInterest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => InterestIdInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await (supabaseAdmin as any)
      .from("content_interests")
      .delete()
      .eq("user_id", context.userId)
      .eq("id", data.id);
    if (error) {
      console.error("removeInterest", error);
      return { error: "Could not remove this preference." };
    }
    return { error: null as string | null };
  });

/** Flips an existing preference between Interested and Not interested. */
export const switchInterest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => InterestIdInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;
    const { data: current } = await db
      .from("content_interests")
      .select("kind")
      .eq("user_id", context.userId)
      .eq("id", data.id)
      .maybeSingle();
    if (!current) return { error: "That preference no longer exists.", item: null as any };
    const { data: row, error } = await db
      .from("content_interests")
      .update({ kind: current.kind === "interested" ? "not_interested" : "interested" })
      .eq("user_id", context.userId)
      .eq("id", data.id)
      .select(COLUMNS)
      .single();
    if (error) {
      console.error("switchInterest", error);
      return { error: "Could not update this preference.", item: null as any };
    }
    return { error: null as string | null, item: row as any };
  });

export const getMyInterests = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;
    const { data, error } = await db
      .from("content_interests")
      .select(COLUMNS)
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(MAX_INTERESTS);
    if (error) {
      console.error("getMyInterests", error);
      return { items: [] as any[] };
    }
    const rows = (data ?? []) as Array<{
      id: string;
      kind: string;
      target_type: string;
      target_id: string;
      label: string | null;
      created_at: string;
    }>;
    // Usernames can change, so accounts are resolved live; the stored label is the fallback.
    const accountIds = rows.filter((r) => r.target_type === "account").map((r) => r.target_id);
    const names = new Map<string, { username: string; emoji: string | null }>();
    if (accountIds.length) {
      const { data: profiles } = await db
        .from("profiles")
        .select("id, username, emoji")
        .in("id", accountIds);
      for (const p of (profiles ?? []) as Array<{
        id: string;
        username: string;
        emoji: string | null;
      }>) {
        names.set(p.id, { username: p.username, emoji: p.emoji ?? null });
      }
    }
    return {
      items: rows.map((row) => {
        const profile = row.target_type === "account" ? names.get(row.target_id) : undefined;
        return {
          ...row,
          label: profile ? `@${profile.username}` : (row.label ?? ""),
          emoji: profile?.emoji ?? null,
        };
      }),
    };
  });
