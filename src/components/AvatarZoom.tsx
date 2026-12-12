import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";
import { ProfileGlyph } from "@/components/ProfileGlyph";
import { prepareProfilePhoto, type PreparedProfilePhoto } from "@/components/ProfilePhotoPicker";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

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
  onChangePhoto,
  onRemovePhoto,
  photoBusy = false,
}: {
  emoji?: string | null;
  photoUrl?: string | null;
  username: string;
  premium?: boolean;
  /** Size and shape of the small avatar. */
  className?: string;
  /** Own profile only: shows "Change Photo" in Focus mode. */
  onChangePhoto?: (photo: PreparedProfilePhoto) => void | Promise<void>;
  /** Own profile only: shows "Remove Photo" in Focus mode (when a photo exists). */
  onRemovePhoto?: () => void | Promise<void>;
  photoBusy?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const busy = photoBusy || preparing;

  const choosePhoto = async (file?: File) => {
    if (!file || !onChangePhoto) return;
    setPreparing(true);
    try {
      await onChangePhoto(await prepareProfilePhoto(file, premium));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not prepare this photo.");
    } finally {
      setPreparing(false);
    }
  };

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
            <p className="max-w-full truncate font-serif text-3xl text-foreground">@{username}</p>
            <div
              className={cn(
                "grid aspect-square w-[min(46vw,11rem)] place-items-center overflow-hidden rounded-full border border-accent/50 bg-card shadow-2xl animate-in zoom-in-90 duration-200 motion-reduce:animate-none",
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
            {(onChangePhoto || (onRemovePhoto && photoUrl)) && (
              <div
                onClick={(event) => event.stopPropagation()}
                className="mt-1 flex w-full max-w-xs flex-col gap-2 sm:flex-row sm:justify-center"
              >
                {onChangePhoto && (
                  <>
                    <input
                      ref={fileInput}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
                      className="sr-only"
                      onChange={(event) => {
                        void choosePhoto(event.target.files?.[0]);
                        event.currentTarget.value = "";
                      }}
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={busy}
                      onClick={() => fileInput.current?.click()}
                      className="flex-1 rounded-full"
                    >
                      {preparing ? "Preparing…" : photoBusy ? "Saving…" : "Change Photo"}
                    </Button>
                  </>
                )}
                {onRemovePhoto && photoUrl && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={() => void onRemovePhoto()}
                    className="flex-1 rounded-full border-destructive/40 text-destructive hover:text-destructive"
                  >
                    Remove Photo
                  </Button>
                )}
              </div>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
