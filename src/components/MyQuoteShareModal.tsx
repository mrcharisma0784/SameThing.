import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { recordAchievementShare } from "@/lib/api/achievements.functions";
import { useAuth } from "@/hooks/use-auth";
import { ShareCardModal } from "@/components/ShareCardModal";
import { ShareChoiceModal } from "@/components/ShareChoiceModal";
import type { ShareFontKey, SharePaletteKey } from "@/lib/share-card-themes";

type QuoteShare = {
  id: string;
  text: string;
  author: string | null;
  is_anonymous: boolean;
  profile?: { username?: string } | null;
  user_id?: string | null;
  is_mine?: boolean;
  share_palette?: SharePaletteKey | null;
  share_font?: ShareFontKey | null;
};

/**
 * Share flow for a Quote: first Direct Link or QuoteCard, then (for the card)
 * the colour/type/format screen.
 */
export function MyQuoteShareModal({ quote, onClose }: { quote: QuoteShare; onClose: () => void }) {
  const { user, profile: viewerProfile } = useAuth();
  const [step, setStep] = useState<"choose" | "card">("choose");
  const recordShare = useServerFn(recordAchievementShare);
  const recordIntent = async () => {
    try {
      await recordShare({ data: { kind: "quote", id: quote.id } });
    } catch {
      // Sharing remains available even if optional achievement evidence is unavailable.
    }
  };
  const isOwner = Boolean(quote.is_mine || (user && quote.user_id === user.id));
  const authorName = getQuoteAttribution(quote, isOwner ? viewerProfile?.username : undefined);

  if (step === "choose") {
    return (
      <ShareChoiceModal
        kind="quote"
        id={quote.id}
        text={quote.text}
        recordIntent={recordIntent}
        onCard={() => setStep("card")}
        onClose={onClose}
      />
    );
  }

  return (
    <ShareCardModal
      kind="quote"
      id={quote.id}
      text={quote.text}
      label={isOwner ? "MyQuote." : "A Quote, shared"}
      byline={isOwner ? authorName : `shared from ${authorName}`}
      isOwner={isOwner}
      initialPalette={quote.share_palette}
      initialFont={quote.share_font}
      invalidateKeys={[
        ["quotes", "today"],
        ["quotes", "mine"],
        ["quote", quote.id],
      ]}
      recordIntent={recordIntent}
      onClose={onClose}
    />
  );
}

function getQuoteAttribution(quote: QuoteShare, viewerUsername?: string) {
  if (quote.is_anonymous) return "anonymous";
  const username = quote.profile?.username ?? viewerUsername;
  if (username) return username.startsWith("@") ? username : `@${username}`;
  return quote.author?.trim() || "anonymous";
}
