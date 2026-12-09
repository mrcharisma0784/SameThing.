import { useEffect, useState } from "react";
import { ArrowLeft, Copy, ImageIcon, Link2, Share2, X } from "lucide-react";
import { toast } from "sonner";
import { getDirectLink, type ShareKind } from "@/lib/share-link";

/**
 * First step of sharing: pick Direct Link (a plain link) or the designed card
 * (ThingCard / QuoteCard), which opens the card share screen.
 */
export function ShareChoiceModal({
  kind,
  id,
  text,
  recordIntent,
  onCard,
  onClose,
}: {
  kind: ShareKind;
  id: string;
  /** Used as the native share text. */
  text: string;
  recordIntent: () => Promise<unknown>;
  onCard: () => void;
  onClose: () => void;
}) {
  const [view, setView] = useState<"choose" | "link">("choose");
  const noun = kind === "thing" ? "Thing" : "Quote";
  const cardName = kind === "thing" ? "ThingCard" : "QuoteCard";
  const url = getDirectLink(kind, id);
  const canNativeShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const copy = async (announce = true) => {
    try {
      await navigator.clipboard.writeText(url);
      if (announce) toast.success("Link copied.");
      return true;
    } catch {
      if (announce) toast.error("Could not copy the link.");
      return false;
    }
  };

  const chooseDirectLink = async () => {
    setView("link");
    void recordIntent().catch(() => {});
    if (await copy(false)) toast.success("Link copied.");
  };

  const shareNative = async () => {
    void recordIntent().catch(() => {});
    try {
      await navigator.share({ title: `A ${noun} on SameThing.`, text, url });
    } catch {
      // Cancelling the native sheet is not an error.
    }
  };

  const optionClass =
    "flex w-full items-center gap-4 rounded-2xl border border-border bg-background p-4 text-left transition-colors hover:border-accent";

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-background/80 px-4 pb-[max(2.5rem,calc(env(safe-area-inset-bottom)+1.5rem))] pt-4 backdrop-blur-sm sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`Share this ${noun}`}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-3xl border border-border bg-card p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            {view === "link" && (
              <button
                type="button"
                aria-label="Back"
                onClick={() => setView("choose")}
                className="-ml-1 rounded-full p-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            <h2 className="font-serif text-2xl italic text-foreground">Share a {noun}.</h2>
          </div>
          <button
            type="button"
            aria-label="Close share dialog"
            onClick={onClose}
            className="rounded-full p-2 text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {view === "choose" ? (
          <div className="mt-4 space-y-3">
            <button type="button" onClick={() => void chooseDirectLink()} className={optionClass}>
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-accent/15 text-accent">
                <Link2 className="h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-medium text-foreground">Direct Link</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  A plain link to this {noun}. Anyone can open it.
                </span>
              </span>
            </button>
            <button type="button" onClick={onCard} className={optionClass}>
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-accent/15 text-accent">
                <ImageIcon className="h-5 w-5" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-medium text-foreground">{cardName}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  A designed card for Stories and posts.
                </span>
              </span>
            </button>
          </div>
        ) : (
          <div className="mt-4">
            <p className="text-xs text-muted-foreground">
              Anyone with this link can open the {noun}. Signing in is only asked when they want to
              react, and brings them right back here.
            </p>
            <input
              readOnly
              value={url}
              aria-label="Direct link"
              onFocus={(event) => event.currentTarget.select()}
              className="mt-3 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-foreground"
            />
            <div className={`mt-3 grid gap-2 ${canNativeShare ? "grid-cols-2" : "grid-cols-1"}`}>
              <button
                type="button"
                onClick={() => void copy()}
                className="flex items-center justify-center gap-2 rounded-full bg-accent px-4 py-3 text-sm text-accent-foreground hover:bg-accent/90"
              >
                <Copy className="h-4 w-4" /> Copy link
              </button>
              {canNativeShare && (
                <button
                  type="button"
                  onClick={() => void shareNative()}
                  className="flex items-center justify-center gap-2 rounded-full border border-border bg-background px-4 py-3 text-sm text-foreground hover:border-accent"
                >
                  <Share2 className="h-4 w-4" /> Share via…
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
