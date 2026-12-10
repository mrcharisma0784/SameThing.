import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  getCloudflareChatContent,
  requestCloudflareChatCompletion,
} from "@/lib/ai/cloudflare.server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { TAGS } from "@/lib/thing-helpers";
import { effectivePlan } from "@/lib/premium";

const Input = z.object({
  text: z.string().min(4).max(1000),
  extra_tags: z.array(z.string().min(1).max(24)).max(20).optional().default([]),
});

/** Ask the configured Cloudflare AI model to pick 1–3 tags that best fit the text. */
export const suggestTags = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => Input.parse(i))
  .handler(async ({ data, context }) => {
    // AI tag suggestions are a PremiumThing. feature
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const profileResult = (await supabaseAdmin
      .from("profiles")
      .select("plan, premium_until, is_test_user")
      .eq("id", context.userId)
      .maybeSingle()) as unknown as {
      data: {
        plan?: string | null;
        premium_until?: string | null;
        is_test_user?: boolean | null;
      } | null;
      error: unknown;
    };
    const { data: prof } = profileResult;
    if (effectivePlan(prof) !== "premium") {
      return { tags: [] as string[], error: "premium" as string | null };
    }

    const allowed = Array.from(new Set([...TAGS, ...data.extra_tags.map((t) => t.toLowerCase())]));
    const sys = `Suggest 1–3 tags that fit the short personal note, using the fixed list. Return one compact JSON object and no other text: {"tags":["tag1"]}. Only pick tags from the allowed list. Prefer 1–2 tags unless clearly relevant.`;
    const user = `Allowed tags:\n${allowed.map((t) => `- ${t}`).join("\n")}\n\nNote:\n"""${data.text.trim()}"""`;

    try {
      const response = await requestCloudflareChatCompletion(
        [
          { role: "system", content: sys },
          { role: "user", content: user },
        ],
        {
          temperature: 0.2,
          max_completion_tokens: 256,
          reasoning_effort: "low",
        },
      );
      const raw = getCloudflareChatContent(response);
      let parsed: { tags?: string[] } = {};
      try {
        parsed = JSON.parse(raw);
      } catch {
        const m = raw.match(/\{[\s\S]*\}/);
        parsed = m ? JSON.parse(m[0]) : {};
      }
      const set = new Set(allowed);
      const tags = (parsed.tags ?? [])
        .map((t) => String(t).toLowerCase().trim())
        .filter((t) => set.has(t))
        .slice(0, 3);
      return { tags, error: null as string | null };
    } catch (e) {
      console.error("suggestTags request failed");
      const message = e instanceof Error ? e.message : "";
      return {
        tags: [],
        error: message.includes("not configured") ? "AI not configured." : (null as string | null),
      };
    }
  });
