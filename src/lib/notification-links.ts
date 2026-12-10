/**
 * Where a notification should open. Comment-related notifications open the exact Thing (or
 * Quote) with the comment in focus, so nobody has to search for the context.
 */
export type NotificationLinkInput = {
  kind: string;
  thing_id: string;
  comment_id?: string | null;
  link?: string | null;
};

export type NotificationTarget =
  | { type: "thing" | "quote"; id: string; commentId: string | null }
  | { type: "link"; href: string };

export function commentAnchor(commentId: string): string {
  return `c-${commentId}`;
}

export function notificationTarget(item: NotificationLinkInput): NotificationTarget | null {
  const commentId = item.comment_id ?? null;
  if (item.kind === "quote_comment" || item.kind === "quote_like") {
    return item.thing_id ? { type: "quote", id: item.thing_id, commentId } : null;
  }
  if (item.link) return { type: "link", href: item.link };
  if (item.kind === "system" || item.kind === "follow") return null;
  return item.thing_id ? { type: "thing", id: item.thing_id, commentId } : null;
}

/** The same target as a path, for browser and installed-app notification clicks. */
export function notificationPath(item: NotificationLinkInput): string | null {
  const target = notificationTarget(item);
  if (!target) return null;
  if (target.type === "link") return target.href;
  const base = target.type === "quote" ? `/quote/${target.id}` : `/thing/${target.id}`;
  return target.commentId ? `${base}#${commentAnchor(target.commentId)}` : base;
}
