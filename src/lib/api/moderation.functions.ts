import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { extractUsernames } from "@/lib/username";
const ScanInput = z.object({
  text: z.string().min(0).max(2000),
});
/** Deterministic draft checks; this endpoint does not call an AI model. */
export const scanContent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i) => ScanInput.parse(i))
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const { scanBannedWords } = await import("@/lib/moderation.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const text = data.text;
    const hits = await scanBannedWords(text);
    const usernames = extractUsernames(text);
    const blockedMentions: string[] = [];
    if (usernames.length) {
      const { data: users } = await supabaseAdmin
        .from("profiles")
        .select("id, username, allow_mentions")
        .in("username", usernames);
      for (const u of (users as unknown as Array<{
        id: string;
        username: string;
        allow_mentions?: boolean;
      }>) ?? []) {
        if (u.allow_mentions === false && u.id !== userId) blockedMentions.push(u.username);
      }
    }
    const warnings: string[] = [];
    if (hits.length)
      warnings.push(
        `Forbidden word(s): ${hits.map((hit) => `"${hit.word}"`).join(", ")}. Please change the text before posting.`,
      );
    if (blockedMentions.length) warnings.push(`@${blockedMentions[0]} doesn't accept mentions.`);
    const block = hits.length > 0 || blockedMentions.length > 0;
    return {
      warnings,
      forbiddenWords: hits.map((hit) => hit.word),
      block,
    };
  });
