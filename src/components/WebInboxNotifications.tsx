import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { getMyNotifications, type NotificationItem } from "@/lib/api/notifications.functions";
import { notificationPath } from "@/lib/notification-links";
import { isQuietNow } from "@/lib/quiet-hours";

const SEEN_KEY_PREFIX = "samething:web-inbox-notifications:";
const MAX_LOCAL_IDS = 240;
const POLL_INTERVAL_MS = 20_000;

export function getWebNotificationPermission(): NotificationPermission | "unsupported" {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  return Notification.permission;
}

/** Permission is intentionally requested only from an explicit user gesture. */
export async function requestWebNotificationPermission(): Promise<
  NotificationPermission | "unsupported"
> {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  return Notification.requestPermission();
}

export function WebInboxNotifications() {
  const { user } = useAuth();
  const userId = user?.id ?? null;

  const { data } = useQuery({
    queryKey: ["web-inbox-notifications", userId],
    queryFn: async () => await getMyNotifications(),
    enabled: Boolean(userId),
    refetchInterval: userId ? POLL_INTERVAL_MS : false,
    refetchIntervalInBackground: true,
    staleTime: 5_000,
  });

  useEffect(() => {
    if (!userId || !data) return;
    if (typeof window === "undefined") return;

    const storageKey = `${SEEN_KEY_PREFIX}${userId}`;
    const currentIds = data.items.map((item) => item.id);
    const previous = readIds(storageKey);

    // The first fetch establishes a baseline and never turns Inbox history into alerts.
    if (!previous) {
      writeIds(storageKey, currentIds);
      return;
    }

    const nextIds = new Set([...previous, ...currentIds]);
    writeIds(storageKey, Array.from(nextIds));
    if (data.silent) return;
    // Quiet hours follow the device clock. Items that arrive meanwhile are already marked as
    // seen above, so they wait in the Inbox instead of popping up when the window ends.
    if (isQuietNow(data.quietHours)) return;

    const silentOffAt = data.silentOffAt ? new Date(data.silentOffAt).getTime() : 0;
    const fresh = data.items.filter(
      (item) => !previous.has(item.id) && new Date(item.created_at).getTime() > silentOffAt,
    );
    if (!fresh.length) return;

    if (getWebNotificationPermission() !== "granted") return;
    void Promise.all(fresh.map((item) => showInboxNotification(item, data.alertStyle)));
  }, [data, userId]);

  return null;
}

function readIds(storageKey: string): Set<string> | null {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return new Set(parsed.filter((value): value is string => typeof value === "string"));
  } catch {
    return null;
  }
}

function writeIds(storageKey: string, ids: string[]) {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(ids.slice(-MAX_LOCAL_IDS)));
  } catch {
    // Storage can be disabled in private browsing; the Inbox remains usable without dedupe.
  }
}

export type AlertStyle = "playful" | "classic";

const PLAYFUL_TITLES: Partial<Record<NotificationItem["kind"], string[]>> = {
  same: ["🤝 Same here!", "🙌 You're not the only one", "✨ Someone gets it"],
  nah: ["🙃 Someone said Nah", "🤷 Not for everyone", "👀 A different take"],
  comment: ["💬 Fresh comment", "🗣️ Someone has thoughts", "💭 Your Thing got a reply"],
  like: ["❤️ Someone liked your Thing", "💛 Your Thing landed", "🌟 New Like"],
  quote_comment: ["💬 Your Quote got a comment", "📝 Words about your words"],
  quote_like: ["❤️ Someone liked your Quote", "🌟 Your Quote landed"],
  mention: ["📣 You were mentioned", "👋 Someone tagged you"],
  follow: ["🔔 New drop from someone you watch", "👀 They just dropped a Thing"],
};

function alertTitle(item: NotificationItem, style: AlertStyle) {
  const options = style === "playful" ? PLAYFUL_TITLES[item.kind] : undefined;
  if (!options) return notificationTitle(item); // system notices always stay plain
  // Stable per item, so the same alert never changes its wording.
  const hash = Array.from(item.id).reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return options[hash % options.length];
}

export async function sendTestNotification(style: AlertStyle) {
  await showInboxNotification(
    {
      id: `test-${Date.now()}`,
      kind: "same",
      thing_id: "",
      thing_title: "Rehearsing arguments in the shower",
      preview: null,
      created_at: new Date().toISOString(),
      link: "/notif-prefs",
    },
    style,
  );
}

async function showInboxNotification(item: NotificationItem, style: AlertStyle) {
  const payload = {
    title: alertTitle(item, style),
    body: notificationBody(item),
    url: item.id.startsWith("test-")
      ? "/notif-prefs"
      : (notificationPath(item) ?? "/notifications"),
    icon: "/pwa-icon-192.png",
    badge: "/pwa-icon-192.png",
    tag: `samething-inbox-${item.id}`,
  };

  try {
    if ("serviceWorker" in navigator) {
      const registration = await navigator.serviceWorker.ready;
      if (registration.active) {
        registration.active.postMessage({ type: "SHOW_INBOX_NOTIFICATION", payload });
        return;
      }
    }
  } catch {
    // Fall back to the browser notification API below.
  }

  if (getWebNotificationPermission() === "granted") {
    const notification = new Notification(payload.title, {
      body: payload.body,
      icon: payload.icon,
      badge: payload.badge,
      tag: payload.tag,
    });
    notification.onclick = () => {
      window.focus();
      window.location.assign(payload.url);
      notification.close();
    };
  }
}

function notificationTitle(item: NotificationItem) {
  if (item.kind === "same") return "Someone said Same";
  if (item.kind === "nah") return "Someone said Nah";
  if (item.kind === "comment") return "New comment on your Thing";
  if (item.kind === "like") return "New Like on your Thing";
  if (item.kind === "quote_comment") return "New comment on your Quote";
  if (item.kind === "quote_like") return "New Like on your Quote";
  if (item.kind === "mention") return "You were mentioned";
  if (item.kind === "follow") return "Someone you watch dropped something new";
  return item.thing_title.replace(/^\[System\]\s*/, "") || "SameThing. update";
}

function notificationBody(item: NotificationItem) {
  const title = item.thing_title.replace(/^\[System\]\s*/, "");
  const preview = item.preview?.trim();
  if (preview) return `${title}\n“${preview}”`;
  return title;
}
