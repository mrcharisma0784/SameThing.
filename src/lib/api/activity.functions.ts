/* eslint-disable @typescript-eslint/no-explicit-any -- some tables are newer than the generated Supabase types. */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { getVisibilityContext, isVisibleTarget } from "@/lib/content-visibility.server";

export type ActivityKind = "like" | "vote" | "comment" | "save";

const SOURCES = {
  like: { table: "thing_likes", columns: "thing_id, created_at" },
  vote: { table: "votes", columns: "thing_id, created_at, vote_type" },
  comment: { table: "comments", columns: "id, thing_id, created_at, text" },
  save: { table: "thing_saves", columns: "thing_id, created_at" },
} as const;

const KindInput = z.object({ kind: z.enum(["like", "vote", "comment", "save"]) });

export const getMyInteractions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => KindInput.parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;
    const source = SOURCES[data.kind];
    const { data: rows, error } = await db
      .from(source.table)
      .select(source.columns)
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw new Error("Could not load your activity.");

    const ids = [...new Set((rows ?? []).map((row: any) => row.thing_id))];
    const { data: things } = ids.length
      ? await db
          .from("things")
          .select("id, title, user_id, visibility")
          .in("id", ids)
          .eq("hidden", false)
          .eq("safety_flag", false)
          .is("deleted_at", null)
      : { data: [] };
    const target = (t: any) => ({
      type: "thing" as const,
      id: t.id,
      authorId: t.user_id,
      audience: t.visibility,
    });
    const visibility = await getVisibilityContext(context.userId, (things ?? []).map(target));
    const titles = new Map<string, string>(
      (things ?? [])
        .filter((t: any) => isVisibleTarget(visibility, target(t)))
        .map((t: any) => [t.id, t.title]),
    );

    return {
      items: (rows ?? []).map((row: any) => ({
        id: (row.id ?? row.thing_id) as string,
        thingId: row.thing_id as string,
        createdAt: row.created_at as string,
        // null when the Thing is gone or no longer visible to this person.
        title: titles.get(row.thing_id) ?? null,
        detail: (data.kind === "comment"
          ? row.text
          : data.kind === "vote"
            ? row.vote_type === "same"
              ? "Same"
              : "Nah"
            : null) as string | null,
      })),
    };
  });

export const removeMyVote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ thing_id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // A database trigger recounts the Thing's votes after the delete.
    const { error } = await supabaseAdmin
      .from("votes")
      .delete()
      .eq("thing_id", data.thing_id)
      .eq("user_id", context.userId);
    return { error: error ? "Could not remove your vote." : (null as string | null) };
  });
