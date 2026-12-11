import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { effectivePlan } from "@/lib/premium";
import { getVisibilityContext, isVisibleTarget } from "@/lib/content-visibility.server";
import { maskHiddenThingCounts } from "@/lib/thing-count-privacy";
import {
  getInterestContext,
  interestBoost,
  isHiddenByInterest,
} from "@/lib/content-interests.server";

const FeedInput = z.object({
  filter: z.enum(["all", "trending", "new", "rare", "watching"]).default("new"),
  language: z.string().default("all"),
  tag: z.string().optional().nullable(),
  cursor: z.string().max(120).nullable().optional(),
  limit: z.number().min(1).max(40).default(20),
});

// Keeps the `user_id IN (...)` list short enough for a PostgREST URL.
const WATCHING_MAX_PROFILES = 300;

// Best-effort: read userId from bearer token if present. Doesn't throw.
async function getOptionalUserId(): Promise<string | null> {
  try {
    const req = getRequest();
    const auth = req?.headers?.get("authorization");
    if (!auth?.startsWith("Bearer ")) return null;
    const token = auth.slice(7);
    if (!token) return null;
    const { createClient } = await import("@supabase/supabase-js");
    const sb = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data } = await sb.auth.getClaims(token);
    return (data?.claims?.sub as string) ?? null;
  } catch {
    return null;
  }
}

type ThingRow = {
  visibility?: string | null;
  id: string;
  user_id: string | null;
  is_anonymous?: boolean | null;
  simplified_text?: string | null;
  title?: string | null;
  language?: string | null;
  tags?: string[] | null;
  is_open_to_chat?: boolean | null;
  comments_closed?: boolean | null;
  hide_likes?: boolean | null;
  hide_votes?: boolean | null;
  same_count?: number | null;
  nah_count?: number | null;
  total_votes?: number | null;
  similarity_score?: number | null;
  comment_count?: number | null;
  like_count?: number | null;
  share_count?: number | null;
  share_palette?: string | null;
  share_font?: string | null;
  liked_by_me?: boolean;
  my_vote?: "same" | "nah" | null;
  is_rare_thing?: boolean | null;
  boosted_at?: string | null;
  boosted_until?: string | null;
  boost_duration_hours?: number | null;
  created_at?: string | null;
  hidden?: boolean | null;
  safety_flag?: boolean | null;
  text?: string | null;
  parent_id?: string | null;
  pinned_at?: string | null;
};

function maskUser<T extends ThingRow>(row: T, viewerId: string | null): T & { is_mine: boolean } {
  const is_mine = !!viewerId && row.user_id === viewerId;
  if (row.is_anonymous) return { ...row, user_id: null, is_mine } as T & { is_mine: boolean };
  return { ...row, is_mine } as T & { is_mine: boolean };
}

async function attachAuthors<T extends ThingRow>(rows: T[]) {
  const ids = Array.from(
    new Set(rows.filter((r) => !r.is_anonymous && r.user_id).map((r) => r.user_id as string)),
  );
  if (ids.length === 0) return rows.map((r) => ({ ...r, author: null }));
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: profs } = (await supabaseAdmin
    .from("profiles")
    .select(
      "id, username, emoji, avatar_url, plan, premium_until, is_test_user, test_user_until, test_user_label",
    )
    .in("id", ids)) as unknown as {
    data: Array<{
      id: string;
      username: string;
      emoji: string;
      avatar_url: string | null;
      plan: string;
      premium_until?: string | null;
      is_test_user?: boolean | null;
      test_user_until?: string | null;
      test_user_label?: string | null;
    }> | null;
  };
  const map = new Map<
    string,
    {
      username: string;
      emoji: string;
      avatar_url: string | null;
      plan: string;
      premium_until?: string | null;
      is_test_user?: boolean | null;
      test_user_until?: string | null;
      test_user_label?: string | null;
    }
  >();
  (profs ?? []).forEach((p) =>
    map.set(p.id, {
      username: p.username,
      emoji: p.emoji,
      avatar_url: p.avatar_url ?? null,
      plan: effectivePlan(p),
      premium_until: p.premium_until ?? null,
      is_test_user: p.is_test_user ?? false,
      test_user_until: p.test_user_until ?? null,
      test_user_label: p.test_user_label ?? null,
    }),
  );
  return rows.map((r) => ({ ...r, author: r.user_id ? (map.get(r.user_id) ?? null) : null }));
}

async function attachThingShares<T extends ThingRow>(rows: T[]) {
  const ids = rows.map((row) => row.id).filter(Boolean);
  if (ids.length === 0) return rows.map((row) => ({ ...row, share_count: 0 }));
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: shares, error } = await supabaseAdmin
    .from("thing_shares" as never)
    .select("thing_id")
    .in("thing_id", ids);
  if (error) {
    console.error("thing share enrichment error", error);
    return rows.map((row) => ({ ...row, share_count: 0 }));
  }
  const counts = new Map<string, number>();
  for (const share of (shares ?? []) as Array<{ thing_id: string }>) {
    counts.set(share.thing_id, (counts.get(share.thing_id) ?? 0) + 1);
  }
  return rows.map((row) => ({ ...row, share_count: counts.get(row.id) ?? 0 }));
}

async function attachThingLikes<T extends ThingRow>(rows: T[], viewerId: string | null) {
  const ids = rows.map((row) => row.id).filter(Boolean);
  if (!viewerId || ids.length === 0) {
    return rows.map((row) => ({
      ...row,
      like_count: Number(row.like_count ?? 0),
      liked_by_me: false,
    }));
  }
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: likes, error } = await supabaseAdmin
    .from("thing_likes")
    .select("thing_id")
    .eq("user_id", viewerId)
    .in("thing_id", ids);
  if (error) console.error("thing like enrichment error", error);
  const likedIds = new Set((likes ?? []).map((like) => like.thing_id));
  return rows.map((row) => ({
    ...row,
    like_count: Number(row.like_count ?? 0),
    liked_by_me: likedIds.has(row.id),
  }));
}

// ---- Cursors ------------------------------------------------------
// Chronological feeds use a keyset cursor "c:<created_at>|<id>" (no OFFSET, stable while new
// Things arrive). Trending is score-ordered, so it pages by position inside a snapshot of the
// 30-day pool: "t:<offset>:<as_of>".
const TIMESTAMP_RE = /^\d{4}-\d{2}-\d{2}T[0-9:.]+(?:Z|[+-]\d{2}:?\d{2})?$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ACTIVE_BOOST_LIMIT = 10;

type FeedCursor =
  | { kind: "time"; at: string; id: string | null }
  | { kind: "offset"; offset: number; asOf: string };

function parseCursor(raw: string | null | undefined): FeedCursor | null {
  if (!raw) return null;
  // Strict validation: the timestamp is interpolated into a PostgREST filter string.
  if (raw.startsWith("t:")) {
    const [, offsetPart, ...rest] = raw.split(":");
    const asOf = rest.join(":");
    const offset = Number(offsetPart);
    if (Number.isInteger(offset) && offset >= 0 && TIMESTAMP_RE.test(asOf)) {
      return { kind: "offset", offset, asOf };
    }
    return null;
  }
  const body = raw.startsWith("c:") ? raw.slice(2) : raw;
  const [at, id] = body.split("|");
  if (!TIMESTAMP_RE.test(at ?? "")) return null;
  if (id && !UUID_RE.test(id)) return null;
  return { kind: "time", at, id: id ?? null };
}

async function attachMyVotes<T extends ThingRow>(rows: T[], viewerId: string | null) {
  const ids = rows.map((row) => row.id).filter(Boolean);
  if (!viewerId || ids.length === 0) return rows.map((row) => ({ ...row, my_vote: null }));
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: votes, error } = await supabaseAdmin
    .from("votes")
    .select("thing_id, vote_type")
    .eq("user_id", viewerId)
    .in("thing_id", ids);
  if (error) {
    console.error("feed vote enrichment error", error);
    // undefined (not null): the card falls back to loading its own vote.
    return rows.map((row) => ({ ...row, my_vote: undefined }));
  }
  const byThing = new Map((votes ?? []).map((vote) => [vote.thing_id, vote.vote_type]));
  return rows.map((row) => ({
    ...row,
    my_vote: (byThing.get(row.id) as "same" | "nah" | undefined) ?? null,
  }));
}

const FEED_COLUMNS =
  "id, simplified_text, title, language, tags, is_anonymous, is_open_to_chat, comments_closed, same_count, nah_count, total_votes, similarity_score, comment_count, like_count, hide_likes, hide_votes, is_rare_thing, thing_type, boosted_at, boosted_until, boost_duration_hours, share_palette, share_font, created_at, user_id, visibility";

export const getFeed = createServerFn({ method: "GET" })
  .inputValidator((i) => FeedInput.parse(i))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const viewerId = await getOptionalUserId();
    const empty = { things: [] as ThingRow[], nextCursor: null as string | null };
    const cursor = parseCursor(data.cursor);

    // Watching: only Things from profiles the viewer watches. Anonymous Things are excluded on
    // purpose: listing a watched person's anonymous posts would reveal who wrote them.
    let watchedIds: string[] | null = null;
    if (data.filter === "watching") {
      if (!viewerId) return empty;
      const { data: follows, error: followsError } = await supabaseAdmin
        .from("follows" as never)
        .select("followed_id")
        .eq("follower_id", viewerId)
        .order("created_at", { ascending: false })
        .limit(WATCHING_MAX_PROFILES);
      if (followsError) {
        console.error("watching follows error", followsError);
        return empty;
      }
      watchedIds = ((follows ?? []) as Array<{ followed_id: string }>).map(
        (row) => row.followed_id,
      );
      if (watchedIds.length === 0) return empty;
    }

    const baseQuery = () => {
      let q = supabaseAdmin
        .from("things")
        .select(FEED_COLUMNS)
        .eq("hidden", false)
        .eq("safety_flag", false)
        .is("deleted_at", null);
      if (watchedIds) q = q.in("user_id", watchedIds).eq("is_anonymous", false);
      else if (data.language !== "all") q = q.eq("language", data.language);
      if (data.tag) q = q.contains("tags", [data.tag]);
      if (data.filter === "rare") q = q.eq("is_rare_thing", true);
      return q;
    };

    const isTrending = data.filter === "trending";
    const asOf = cursor?.kind === "offset" ? cursor.asOf : new Date().toISOString();
    let q = baseQuery();
    if (isTrending) {
      // Fixed pool: everything created in the 30 days up to the snapshot time.
      const since = new Date(new Date(asOf).getTime() - 30 * 24 * 3600 * 1000).toISOString();
      q = q
        .gte("created_at", since)
        .lte("created_at", asOf)
        .order("created_at", { ascending: false })
        .limit(200);
    } else {
      q = q.order("created_at", { ascending: false }).order("id", { ascending: false });
      if (cursor?.kind === "time") {
        q = cursor.id
          ? q.or(`created_at.lt.${cursor.at},and(created_at.eq.${cursor.at},id.lt.${cursor.id})`)
          : q.lt("created_at", cursor.at);
      }
      // One extra row tells us whether another page exists without a count query.
      q = q.limit(data.limit + 1);
    }

    const { data: fetched, error } = await q;
    if (error) {
      console.error("feed error", error);
      return empty;
    }
    const rows = (fetched ?? []) as unknown as ThingRow[];

    // First page of New: active Boosts come from their own small query so they are never
    // lost to the page window. Later pages are purely chronological.
    let boostedRows: ThingRow[] = [];
    if (data.filter === "new" && !cursor) {
      const { data: boosted, error: boostError } = await baseQuery()
        .gt("boosted_until", new Date().toISOString())
        .order("boosted_at", { ascending: false })
        .limit(ACTIVE_BOOST_LIMIT);
      if (boostError) console.error("feed boost error", boostError);
      boostedRows = (boosted ?? []) as unknown as ThingRow[];
    }

    let pageRows: ThingRow[];
    let nextCursor: string | null = null;
    if (isTrending) {
      pageRows = rows;
    } else {
      const hasMore = rows.length > data.limit;
      pageRows = rows.slice(0, data.limit);
      const last = pageRows[pageRows.length - 1];
      if (hasMore && last?.created_at) nextCursor = `c:${last.created_at}|${last.id}`;
    }

    const pool = [...pageRows];
    const poolIds = new Set(pool.map((row) => row.id));
    for (const row of boostedRows) if (!poolIds.has(row.id)) pool.push(row);

    const visibility = await getVisibilityContext(
      viewerId,
      pool.map((row) => ({
        type: "thing" as const,
        id: row.id,
        authorId: row.user_id,
        audience: row.visibility,
      })),
    );
    // "Not interested" choices (post, public author, topic). In Watching only the post counts:
    // following someone is an explicit choice that wins over an account or topic preference.
    const interests = await getInterestContext(viewerId);
    const interestTarget = (row: ThingRow) => ({
      type: "thing" as const,
      id: row.id,
      authorId: row.user_id,
      isAnonymous: row.is_anonymous,
      tags: row.tags,
    });
    const isVisible = (row: ThingRow) =>
      isVisibleTarget(visibility, {
        type: "thing",
        id: row.id,
        authorId: row.user_id,
        audience: row.visibility,
      }) &&
      !isHiddenByInterest(interests, interestTarget(row), {
        postOnly: data.filter === "watching",
      });
    const visiblePage = pageRows.filter(isVisible);

    let ordered: ThingRow[] = visiblePage;
    if (isTrending) {
      const withShares = await attachThingShares(visiblePage);
      const now = Date.now();
      const score = (row: ThingRow) => {
        const votes = row.hide_votes ? 0 : Number(row.total_votes ?? 0);
        const same = row.hide_votes ? 0 : Number(row.same_count ?? 0);
        const likes = row.hide_likes ? 0 : Number(row.like_count ?? 0);
        const comments = Number(row.comment_count ?? 0);
        const shares = Number(row.share_count ?? 0);
        const ageHours = Math.max(0, (now - new Date(row.created_at ?? now).getTime()) / 3600000);
        const interest = votes * 2 + same + likes * 3 + comments * 4 + shares * 5;
        return (
          (Math.log1p(interest) / Math.pow(ageHours + 2, 0.25)) *
          interestBoost(interests, interestTarget(row))
        );
      };
      const sorted = [...withShares].sort((a, b) => {
        const delta = score(b) - score(a);
        if (Math.abs(delta) > 0.0001) return delta;
        return new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime();
      });
      const offset = cursor?.kind === "offset" ? cursor.offset : 0;
      ordered = sorted.slice(offset, offset + data.limit);
      if (offset + data.limit < sorted.length) nextCursor = `t:${offset + data.limit}:${asOf}`;
      // Share counts for trending are already attached; keep them.
    } else {
      if (data.filter === "new" && !cursor) {
        // Newest head stays on top; active Boosts sit directly beneath it. Boost has no
        // effect on Trending.
        const head = visiblePage.slice(0, 3);
        const boosted = boostedRows
          .filter(isVisible)
          .filter((row) => !head.some((item) => item.id === row.id));
        const boostedIds = new Set(boosted.map((row) => row.id));
        const remainder = visiblePage.slice(3).filter((row) => !boostedIds.has(row.id));
        ordered = [...head, ...boosted, ...remainder];
      }
      ordered = await attachThingShares(ordered);
    }

    const masked = ordered.map((r) => maskUser(r, viewerId));
    const [withLikes, votes] = await Promise.all([
      attachThingLikes(masked, viewerId),
      attachMyVotes(masked, viewerId),
    ]);
    const myVoteById = new Map(votes.map((row) => [row.id, row.my_vote]));
    const merged = withLikes.map((row) => ({ ...row, my_vote: myVoteById.get(row.id) }));
    const withAuthors = await attachAuthors(merged);
    return { things: withAuthors.map((row) => maskHiddenThingCounts(row)), nextCursor };
  });

export const getThing = createServerFn({ method: "GET" })
  .inputValidator((i) => z.object({ id: z.string().uuid() }).parse(i))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const viewerId = await getOptionalUserId();
    const { data: rawThing } = await supabaseAdmin
      .from("things")
      .select(
        "id, simplified_text, title, language, tags, is_anonymous, is_open_to_chat, comments_closed, same_count, nah_count, total_votes, similarity_score, comment_count, like_count, hide_likes, hide_votes, is_rare_thing, thing_type, boosted_at, boosted_until, boost_duration_hours, share_palette, share_font, created_at, user_id, hidden, safety_flag, visibility",
      )
      .eq("id", data.id)
      .eq("hidden", false)
      .eq("safety_flag", false)
      .is("deleted_at", null)
      .maybeSingle();
    const thing = rawThing as unknown as ThingRow | null;
    if (!thing) return { thing: null, comments: [] };
    const thingVisibility = await getVisibilityContext(viewerId, [
      { type: "thing", id: data.id, authorId: thing.user_id, audience: thing.visibility },
    ]);
    if (
      !isVisibleTarget(thingVisibility, {
        type: "thing",
        id: data.id,
        authorId: thing.user_id,
        audience: thing.visibility,
      })
    ) {
      return { thing: null, comments: [] };
    }
    const [maskedThing] = await attachAuthors(
      await attachThingLikes([maskUser(thing as unknown as ThingRow, viewerId)], viewerId),
    );
    const { data: comments } = await supabaseAdmin
      .from("comments")
      .select("id, text, is_anonymous, created_at, edited_at, user_id, parent_id, pinned_at")
      .eq("thing_id", data.id)
      .eq("hidden", false)
      .order("pinned_at", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: true })
      .limit(200);
    const commentRows = (comments ?? []) as Array<ThingRow>;
    const commentVisibility = await getVisibilityContext(
      viewerId,
      commentRows.map((comment) => ({
        type: "comment" as const,
        id: comment.id,
        authorId: comment.user_id,
      })),
    );
    const maskedComments = await attachAuthors(
      commentRows
        .filter((comment) =>
          isVisibleTarget(commentVisibility, {
            type: "comment",
            id: comment.id,
            authorId: comment.user_id,
          }),
        )
        .map((c) => maskUser(c, viewerId)),
    );
    return {
      thing: maskHiddenThingCounts(maskedThing),
      comments: maskedComments,
    };
  });
