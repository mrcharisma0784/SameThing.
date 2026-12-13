import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Copy, Download, Share2, X } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { setShareCardTheme } from "@/lib/api/share-card.functions";
import { useAuth } from "@/hooks/use-auth";
import { effectivePlan } from "@/lib/premium";
import { isLabThingActive } from "@/lib/test-user";
import { getSiteUrl } from "@/lib/site-url";
import { getDirectLink } from "@/lib/share-link";
import {
  SHARE_FONTS,
  SHARE_FONT_KEYS,
  SHARE_FORMATS,
  SHARE_PALETTES,
  SHARE_PALETTE_KEYS,
  resolveFontKey,
  resolvePaletteKey,
  shareThemeCost,
  type ShareFontKey,
  type ShareFormat,
  type SharePaletteKey,
} from "@/lib/share-card-themes";
import { drawShareCard, ensureShareFonts, shareCardSize } from "@/lib/share-card-render";

type ShareTarget = "WhatsApp" | "X" | "Pinterest" | "Telegram" | "Instagram" | "Snapchat";
const SHARE_TARGETS: ShareTarget[] = [
  "WhatsApp",
  "X",
  "Pinterest",
  "Telegram",
  "Instagram",
  "Snapchat",
];

export type ShareCardModalProps = {
  kind: "thing" | "quote";
  id: string;
  /** The text printed on the card. */
  text: string;
  /** Top label on the card, e.g. "MyThing." or "A Quote, shared". */
  label: string;
  /** Attribution line on the card. */
  byline: string;
  /** Optional second footer line (votes, etc.). */
  meta?: string;
  /** Things only: share of "Same" votes, shown as a bar. */
  samePercent?: number;
  isOwner: boolean;
  initialPalette?: string | null;
  initialFont?: string | null;
  /** Query keys to refresh after the owner saves a style. */
  invalidateKeys: unknown[][];
  /** Records the share for achievements / ranking signals. Failures are ignored. */
  recordIntent: () => Promise<unknown>;
  onClose: () => void;
  /** Lets the parent update its own copy after a successful save. */
  onStyleSaved?: (palette: SharePaletteKey, font: ShareFontKey) => void;
};

export function ShareCardModal({
  kind,
  id,
  text,
  label,
  byline,
  meta,
  samePercent,
  isOwner,
  initialPalette,
  initialFont,
  invalidateKeys,
  recordIntent,
  onClose,
  onStyleSaved,
}: ShareCardModalProps) {
  const { user, profile, refreshProfile } = useAuth();
  const queryClient = useQueryClient();
  const saveStyle = useServerFn(setShareCardTheme);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [rendered, setRendered] = useState(false);
  const [format, setFormat] = useState<ShareFormat>("story");
  const [paletteKey, setPaletteKey] = useState<SharePaletteKey>(resolvePaletteKey(initialPalette));
  const [fontKey, setFontKey] = useState<ShareFontKey>(resolveFontKey(initialFont));
  const [savedPalette, setSavedPalette] = useState<SharePaletteKey>(
    resolvePaletteKey(initialPalette),
  );
  const [savedFont, setSavedFont] = useState<ShareFontKey>(resolveFontKey(initialFont));
  const [styleSaving, setStyleSaving] = useState(false);

  const noun = kind === "thing" ? "Thing" : "Quote";
  const cardName = kind === "thing" ? "ThingCard" : "QuoteCard";
  const filePrefix = kind === "thing" ? "mything" : "myquote";
  const publicUrl = getDirectLink(kind, id);
  const isLab = isLabThingActive(profile);
  const isPremium = effectivePlan(profile) === "premium" || isLab;
  const styleDirty = paletteKey !== savedPalette || fontKey !== savedFont;
  const styleCost = shareThemeCost(savedPalette, savedFont, paletteKey, fontKey, isPremium);
  const shareTitle = isOwner ? `My${noun}. · SameThing.` : `A ${noun} on SameThing.`;
  const { width: cardWidth, height: cardHeight } = shareCardSize(format);

  useEffect(() => {
    const nextPalette = resolvePaletteKey(initialPalette);
    const nextFont = resolveFontKey(initialFont);
    setPaletteKey(nextPalette);
    setFontKey(nextFont);
    setSavedPalette(nextPalette);
    setSavedFont(nextFont);
  }, [id, initialPalette, initialFont]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    const input = {
      kind,
      samePercent,
      label,
      text,
      byline,
      meta,
      site: getSiteUrl().replace(/^https?:\/\//i, ""),
      paletteKey,
      fontKey,
      format,
    };
    // Draw at once with whatever is available, then again when the web font is ready.
    drawShareCard(canvas, input);
    setRendered(true);
    void ensureShareFonts(fontKey, text).then(() => {
      if (cancelled) return;
      drawShareCard(canvas, input);
    });
    return () => {
      cancelled = true;
    };
  }, [kind, samePercent, label, text, byline, meta, paletteKey, fontKey, format]);

  const persistStyle = async () => {
    if (!isOwner || !styleDirty || styleSaving) return;
    if (!user) {
      toast.error("Sign in to save a card style.");
      return;
    }
    if (!isPremium && !isLab && Number(profile?.same_credits ?? 0) < styleCost) {
      toast.error(`You need ${styleCost} Same Credits for this card style change.`);
      return;
    }
    setStyleSaving(true);
    try {
      const result = await saveStyle({
        data: { target_type: kind, target_id: id, palette: paletteKey, font: fontKey },
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setSavedPalette(paletteKey);
      setSavedFont(fontKey);
      onStyleSaved?.(paletteKey, fontKey);
      await Promise.all([
        refreshProfile(),
        ...invalidateKeys.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
      ]);
      toast.success(
        result.cost ? `Card style saved · −${result.cost} credits.` : "Card style saved.",
      );
    } catch {
      toast.error("Could not save this card style.");
    } finally {
      setStyleSaving(false);
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      toast.success("Link copied.");
    } catch {
      toast.error("Could not copy the link.");
    }
  };

  const saveImage = () => {
    void recordIntent().catch(() => {});
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = `${filePrefix}-${id}-${format}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  const shareNative = async () => {
    void recordIntent().catch(() => {});
    const canvas = canvasRef.current;
    if (!canvas || !navigator.share) {
      await copyLink();
      return;
    }
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    const file = blob
      ? new File([blob], `${filePrefix}-${id}-${format}.png`, { type: "image/png" })
      : null;
    try {
      if (file && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ title: shareTitle, text, url: publicUrl, files: [file] });
      } else {
        await navigator.share({ title: shareTitle, text, url: publicUrl });
      }
    } catch {
      // Native share cancellation is intentionally silent.
    }
  };

  const shareTo = (target: ShareTarget) => {
    void recordIntent().catch(() => {});
    const encodedUrl = encodeURIComponent(publicUrl);
    const encodedText = encodeURIComponent(`“${text}” — ${publicUrl}`);
    const urls: Record<ShareTarget, string> = {
      WhatsApp: `https://wa.me/?text=${encodedText}`,
      X: `https://twitter.com/intent/tweet?text=${encodedText}`,
      Pinterest: `https://www.pinterest.com/pin/create/button/?url=${encodedUrl}&description=${encodeURIComponent(text)}`,
      Telegram: `https://t.me/share/url?url=${encodedUrl}&text=${encodeURIComponent(text)}`,
      Instagram: "https://www.instagram.com/",
      Snapchat: "https://www.snapchat.com/",
    };
    window.open(urls[target], "_blank", "noopener,noreferrer");
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-background/80 p-2 backdrop-blur-sm sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`Share this ${noun}`}
    >
      <div className="max-h-[95vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl border border-border bg-card p-5 shadow-2xl sm:rounded-3xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-serif text-2xl italic text-foreground">{cardName}.</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {isOwner
                ? kind === "thing"
                  ? "Turn this thought into a card worth passing on."
                  : "Give this feeling a card of its own."
                : `Shared with attribution to ${byline}.`}
            </p>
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

        <div className="mx-auto mt-4 max-w-[300px] overflow-hidden rounded-2xl bg-background shadow-lg">
          <canvas
            ref={canvasRef}
            width={cardWidth}
            height={cardHeight}
            aria-label={`${cardName} preview`}
            className={`block h-auto w-full ${rendered ? "opacity-100" : "opacity-0"}`}
          />
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2">
          {SHARE_FORMATS.map((option) => {
            const active = format === option.key;
            return (
              <button
                key={option.key}
                type="button"
                onClick={() => setFormat(option.key)}
                aria-pressed={active}
                className={`rounded-full border px-3 py-2 text-center text-xs transition-colors ${
                  active
                    ? "border-accent bg-accent text-accent-foreground"
                    : "border-border bg-background text-muted-foreground hover:text-foreground"
                }`}
              >
                {option.label} · {option.width} × {option.height}
              </button>
            );
          })}
        </div>

        <div className="mt-4 space-y-4 rounded-2xl border border-border bg-background/50 p-3">
          <div>
            <p className="mb-2 text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
              Colour
            </p>
            <div className="flex flex-wrap gap-2">
              {SHARE_PALETTE_KEYS.map((key) => {
                const option = SHARE_PALETTES[key];
                const active = paletteKey === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setPaletteKey(key)}
                    aria-label={`Use ${option.label} colour`}
                    title={option.label}
                    aria-pressed={active}
                    className={`grid h-8 w-8 place-items-center rounded-full border transition-transform ${active ? "scale-110 border-foreground" : "border-border"}`}
                  >
                    <span
                      className="h-5 w-5 rounded-full border border-black/10"
                      style={{
                        background: `linear-gradient(135deg, ${option.start}, ${option.swatch})`,
                      }}
                    />
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <p className="mb-2 text-[11px] uppercase tracking-[0.18em] text-muted-foreground">
              Type
            </p>
            <div className="flex flex-wrap gap-2">
              {SHARE_FONT_KEYS.map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFontKey(key)}
                  aria-pressed={fontKey === key}
                  className={`rounded-full border px-3 py-1 text-sm transition-colors ${fontKey === key ? "border-accent bg-accent/10 text-foreground" : "border-border text-muted-foreground hover:text-foreground"}`}
                  style={{
                    fontFamily: SHARE_FONTS[key].family,
                    fontStyle: SHARE_FONTS[key].style,
                    fontWeight: SHARE_FONTS[key].weight,
                  }}
                >
                  {SHARE_FONTS[key].label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {isOwner && styleDirty && (
          <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-accent/25 bg-accent/5 px-3 py-2">
            <p className="text-[12px] text-muted-foreground">
              {isPremium ? "Premium · free" : `Save style · −${styleCost} Credits`}
            </p>
            <button
              type="button"
              onClick={() => void persistStyle()}
              disabled={
                styleSaving ||
                (!isPremium && !isLab && Number(profile?.same_credits ?? 0) < styleCost)
              }
              className="shrink-0 rounded-full bg-accent px-3 py-1.5 text-xs text-accent-foreground transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {styleSaving ? "Saving…" : "Save style"}
            </button>
          </div>
        )}

        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => void copyLink()}
            className="flex items-center justify-center gap-2 rounded-full border border-border bg-background px-4 py-3 text-sm text-foreground hover:border-accent"
          >
            <Copy className="h-4 w-4" /> Copy link
          </button>
          <button
            type="button"
            onClick={saveImage}
            className="flex items-center justify-center gap-2 rounded-full border border-border bg-background px-4 py-3 text-sm text-foreground hover:border-accent"
          >
            <Download className="h-4 w-4" /> Save image
          </button>
        </div>
        <button
          type="button"
          onClick={() => void shareNative()}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-accent px-4 py-3 text-sm text-accent-foreground hover:bg-accent/90"
        >
          <Share2 className="h-4 w-4" /> Share via…
        </button>
        <div className="mt-4 flex flex-wrap gap-2">
          {SHARE_TARGETS.map((target) => (
            <button
              key={target}
              type="button"
              onClick={() => shareTo(target)}
              className="rounded-full border border-border bg-background px-3 py-2 text-xs text-muted-foreground hover:border-accent hover:text-foreground"
            >
              {target}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
