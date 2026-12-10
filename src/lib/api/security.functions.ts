import { createServerFn } from "@tanstack/react-start";
/* eslint-disable @typescript-eslint/no-explicit-any -- known_devices is newer than the generated types. */
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

function describeAgent(ua: string | null | undefined) {
  if (!ua) return "an unknown device";
  const os = /android/i.test(ua)
    ? "Android"
    : /iphone|ipad|ios/i.test(ua)
      ? "iOS"
      : /windows/i.test(ua)
        ? "Windows"
        : /mac os|macintosh/i.test(ua)
          ? "macOS"
          : /linux/i.test(ua)
            ? "Linux"
            : null;
  const browser = /edg\//i.test(ua)
    ? "Edge"
    : /opr\/|opera/i.test(ua)
      ? "Opera"
      : /firefox|fxios/i.test(ua)
        ? "Firefox"
        : /chrome|crios/i.test(ua)
          ? "Chrome"
          : /safari/i.test(ua)
            ? "Safari"
            : null;
  return [browser, os].filter(Boolean).join(" on ") || "an unknown device";
}

/**
 * Called once per browser session after sign-in. The first device an account ever uses is
 * just remembered; every later new device triggers a security message to the account.
 */
export const registerDevice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z
      .object({
        device_key: z.string().min(16).max(64),
        user_agent: z.string().max(400).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const db = supabaseAdmin as any;
    const now = new Date().toISOString();

    const { data: existing } = await db
      .from("known_devices")
      .select("device_key")
      .eq("user_id", context.userId)
      .eq("device_key", data.device_key)
      .maybeSingle();
    if (existing) {
      await db
        .from("known_devices")
        .update({ last_seen_at: now, user_agent: data.user_agent ?? null })
        .eq("user_id", context.userId)
        .eq("device_key", data.device_key);
      return { isNew: false };
    }

    const { count } = await db
      .from("known_devices")
      .select("device_key", { count: "exact", head: true })
      .eq("user_id", context.userId);
    const { error } = await db.from("known_devices").insert({
      user_id: context.userId,
      device_key: data.device_key,
      user_agent: data.user_agent ?? null,
    });
    // A parallel tab already registered it.
    if (error) return { isNew: false };
    if (!count) return { isNew: false };

    const device = describeAgent(data.user_agent);
    await db.from("system_messages").insert({
      recipient_id: context.userId,
      kind: "security",
      title: "New sign-in to your account",
      body: `Signed in from ${device} on ${new Date().toUTCString()}. If this wasn't you, sign out all other devices and change your password.`,
      link: "/account#sessions",
      meta: { device_key: data.device_key, new_device: true },
    });
    return { isNew: true };
  });
