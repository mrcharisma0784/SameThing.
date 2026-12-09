import { getSiteUrl } from "@/lib/site-url";

export type ShareKind = "thing" | "quote";

export function sharePath(kind: ShareKind, id: string) {
  return `/${kind}/${encodeURIComponent(id)}`;
}

/**
 * The public, direct link for a Thing or Quote.
 * Uses the page's own origin on real hosts (so previews link to themselves) and
 * the configured site URL inside local/dev or webview contexts.
 */
export function getDirectLink(kind: ShareKind, id: string) {
  const path = sharePath(kind, id);
  if (typeof window !== "undefined") {
    const { protocol, hostname, origin } = window.location;
    const isWeb = protocol === "https:" || protocol === "http:";
    const isLocal =
      hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]" || !hostname;
    if (isWeb && !isLocal) return `${origin}${path}`;
  }
  return getSiteUrl(path);
}
