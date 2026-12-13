import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { recordAchievementShare } from "@/lib/api/achievements.functions";
import { recordThingShare } from "@/lib/api/things.functions";
import type { ThingCardData } from "@/components/ThingCard";
import { useAuth } from "@/hooks/use-auth";
import { ShareCardModal } from "@/components/ShareCardModal";
import { ShareChoiceModal } from "@/components/ShareChoiceModal";

/**
 * Share flow for a Thing: first Direct Link or ThingCard, then (for the card)
 * the colour/type/format screen.
 */
export function MyThingShareModal({
  thing,
  onClose,
  onStyleSaved,
}: {
  thing: ThingCardData;
  onClose: () => void;
  onStyleSaved?: (palette: string, font: string) => void;
}) {
  const { user } = useAuth();
  const [step, setStep] = useState<"choose" | "card">("choose");
  const recordShare = useServerFn(recordAchievementShare);
  const recordThingShareSignal = useServerFn(recordThingShare);
  const recordIntent = () =>
    Promise.allSettled([
      recordShare({ data: { kind: "thing", id: thing.id } }),
      recordThingShareSignal({ data: { thing_id: thing.id } }),
    ]);
  const isOwnThing = Boolean(thing.is_mine || (user && thing.user_id === user.id));
  const authorName = thing.author?.username ? `@${thing.author.username}` : "anonymous";

  if (step === "choose") {
    return (
      <ShareChoiceModal
        kind="thing"
        id={thing.id}
        text={thing.simplified_text}
        recordIntent={recordIntent}
        onCard={() => setStep("card")}
        onClose={onClose}
      />
    );
  }

  return (
    <ShareCardModal
      kind="thing"
      id={thing.id}
      text={thing.simplified_text}
      label={isOwnThing ? "MyThing." : "A Thing, shared"}
      byline={isOwnThing ? authorName : `shared from ${authorName}`}
      meta={
        thing.hide_votes
          ? "Votes hidden"
          : `${thing.total_votes ?? 0} ${(thing.total_votes ?? 0) === 1 ? "vote" : "votes"}`
      }
      samePercent={
        !thing.hide_votes && (thing.total_votes ?? 0) > 0
          ? (thing.similarity_score ?? 0)
          : undefined
      }
      isOwner={isOwnThing}
      initialPalette={thing.share_palette}
      initialFont={thing.share_font}
      invalidateKeys={[["feed"], ["my-things"], ["thing", thing.id]]}
      onStyleSaved={onStyleSaved}
      recordIntent={recordIntent}
      onClose={onClose}
    />
  );
}
