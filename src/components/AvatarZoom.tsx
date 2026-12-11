import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";
import { ProfileGlyph } from "@/components/ProfileGlyph";

/**
 * Profile avatar that opens large when tapped. Tapping anywhere (or pressing Escape)
 * brings it back to normal.
 */
export function AvatarZoom({
  emoji,
  photoUrl,
  username,
  premium = false,
  className,
}: {
  emoji?: string | null;
  photoUrl?: string | null;
  username: string;
  premium?: boolean;
  /** Size and shape of the small avatar. */
  className?: string;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`View @${username}'s profile picture`}
        className={cn(
          "pressable grid h-16 w-16 shrink-0 cursor-zoom-in place-items-center rounded-full border border-accent/50 bg-background text-3xl",
          premium && "premium-ring",
          className,
        )}
      >
        <ProfileGlyph
          value={emoji}
          photoUrl={photoUrl}
          photoClassName="h-full w-full"
          className="h-8 w-8"
        />
      </button>
      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`@${username}'s profile picture`}
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-[100] flex cursor-zoom-out flex-col items-center justify-center gap-4 bg-background/90 p-6 backdrop-blur-md animate-in fade-in duration-200 motion-reduce:animate-none"
          >
            <p className="font-serif text-xl text-foreground">@{username}</p>
            <div
              className={cn(
                "grid aspect-square w-[min(64vw,17rem)] place-items-center overflow-hidden rounded-full border border-accent/50 bg-card shadow-2xl animate-in zoom-in-90 duration-200 motion-reduce:animate-none",
                premium && "premium-ring",
              )}
            >
              {photoUrl ? (
                <img
                  src={photoUrl}
                  alt={`@${username}`}
                  decoding="async"
                  className="h-full w-full object-cover"
                />
              ) : (
                <span aria-hidden="true" className="text-[6rem] leading-none">
                  {emoji || "✹"}
                </span>
              )}
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
