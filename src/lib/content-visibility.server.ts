import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { getPausedUserIds } from "@/lib/account-lifecycle.server";

export type VisibilityTargetType = "thing" | "quote" | "comment" | "user";

export type VisibilityTarget = {
  type: VisibilityTargetType;
  id: string;
  authorId?: string | null;
  /** Thing audience. Missing means public. */
  audience?: ThingVisibility | string | null;
};

export type ThingVisibility = "public" | "followers" | "private";

type VisibilityContext = {
  hiddenKeys: Set<string>;
  blockedUserIds: Set<string>;
  pausedUserIds: Set<string>;
  viewerId: string | null;
  followedAuthorIds: Set<string>;
};

function key(type: VisibilityTargetType, id: string) {
  return `${type}:${id}`;
}

/**
 * Reports and blocks are viewer-owned privacy decisions. The service-role reads
 * used by server functions must apply them before enrichment or serialization.
 */
export async function getVisibilityContext(
  viewerId: string | null,
  targets: VisibilityTarget[],
): Promise<VisibilityContext> {
  if (targets.length === 0)
    return {
      hiddenKeys: new Set(),
      blockedUserIds: new Set(),
      pausedUserIds: new Set(),
      viewerId,
      followedAuthorIds: new Set(),
    };

  const authorIds = Array.from(
    new Set(targets.map((target) => target.authorId).filter((id): id is string => Boolean(id))),
  );
  const pausedUserIdsPromise = getPausedUserIds(authorIds);
  if (!viewerId) {
    return {
      hiddenKeys: new Set(),
      blockedUserIds: new Set(),
      pausedUserIds: await pausedUserIdsPromise,
      viewerId: null,
      followedAuthorIds: new Set(),
    };
  }

  const idsByType = new Map<VisibilityTargetType, string[]>();
  for (const target of targets) {
    const ids = idsByType.get(target.type) ?? [];
    ids.push(target.id);
    idsByType.set(target.type, ids);
  }

  const reportReads = Array.from(idsByType.entries()).map(async ([type, ids]) => {
    const { data } = await supabaseAdmin
      .from("reports")
      .select("target_type, target_id")
      .eq("reporter_id", viewerId)
      .eq("target_type", type)
      .in("target_id", Array.from(new Set(ids)));
    return (data ?? []) as Array<{ target_type: VisibilityTargetType; target_id: string }>;
  });

  const needsFollows = targets.some((target) => target.audience === "followers");
  const followReadPromise =
    needsFollows && authorIds.length
      ? supabaseAdmin
          .from("follows" as never)
          .select("followed_id")
          .eq("follower_id", viewerId)
          .in("followed_id", authorIds)
          .then(({ data }) => (data ?? []) as unknown as Array<{ followed_id: string }>)
      : Promise.resolve([] as Array<{ followed_id: string }>);

  const [reportRows, { data: blockRows }, pausedUserIds, followRows] = await Promise.all([
    Promise.all(reportReads).then((groups) => groups.flat()),
    supabaseAdmin
      .from("blocks" as never)
      .select("blocker_id, blocked_id")
      .or(`blocker_id.eq.${viewerId},blocked_id.eq.${viewerId}`),
    pausedUserIdsPromise,
    followReadPromise,
  ]);

  const hiddenKeys = new Set(reportRows.map((report) => key(report.target_type, report.target_id)));
  const blockedUserIds = new Set<string>();
  for (const block of (blockRows ?? []) as unknown as Array<{
    blocker_id: string;
    blocked_id: string;
  }>) {
    if (block.blocker_id === viewerId) blockedUserIds.add(block.blocked_id);
    if (block.blocked_id === viewerId) blockedUserIds.add(block.blocker_id);
  }

  return {
    hiddenKeys,
    blockedUserIds,
    pausedUserIds,
    viewerId,
    followedAuthorIds: new Set(followRows.map((row) => row.followed_id)),
  };
}

export function isVisibleTarget(context: VisibilityContext, target: VisibilityTarget) {
  if (context.hiddenKeys.has(key(target.type, target.id))) return false;
  if (target.authorId && context.pausedUserIds.has(target.authorId)) return false;
  if (target.authorId && context.blockedUserIds.has(target.authorId)) return false;
  const audience = target.audience ?? "public";
  if (audience !== "public") {
    const isAuthor = Boolean(target.authorId && target.authorId === context.viewerId);
    if (!isAuthor) {
      if (audience === "private") return false;
      if (audience === "followers" && !context.followedAuthorIds.has(target.authorId ?? ""))
        return false;
    }
  }
  return true;
}

export function filterVisibleTargets<T extends VisibilityTarget>(
  context: VisibilityContext,
  rows: T[],
): T[] {
  return rows.filter((row) => isVisibleTarget(context, row));
}

export function getBlockedUserIds(context: VisibilityContext) {
  return context.blockedUserIds;
}
