import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Eye, MoreHorizontal, X } from "lucide-react";
import { AvatarZoom } from "@/components/AvatarZoom";
import { Brand } from "@/components/Brand";
import { getPublicProfile } from "@/lib/api/me.functions";
import { profileDisplayTags } from "@/lib/test-user";
import { displayBio } from "@/lib/profile-display";
import { ThingCard, type ThingCardData } from "@/components/ThingCard";

type PreviewProfile = Parameters<typeof profileDisplayTags>[0];

/**
 * Read-only view of the profile exactly as other people see it (same layout as the public
 * user page, including the actions menu and the watch button), using the (possibly unsaved)
 * username and bio from the edit form. The two action buttons react to taps but are mocks
 * that do nothing; the Things below are inert.
 */
export function ProfilePreviewModal({
  username,
  bio,
  emoji,
  avatarUrl,
  plan,
  tagSource,
  savedUsername,
  onClose,
}: {
  username: string;
  bio: string | null;
  emoji?: string | null;
  avatarUrl?: string | null;
  plan: string;
  tagSource: PreviewProfile;
  /** The username currently saved; used to load the public things and counts. */
  savedUsername: string;
  onClose: () => void;
}) {
  const fetchProfile = useServerFn(getPublicProfile);
  const { data, isLoading } = useQuery({
    queryKey: ["public-profile", savedUsername],
    queryFn: () => fetchProfile({ data: { username: savedUsername } }),
    enabled: Boolean(savedUsername),
  });
  const publicProfile = data?.profile as
    | { follower_count: number; following_count: number; rare_thing_count: number }
    | null
    | undefined;
  const things = (data?.things ?? []) as unknown as ThingCardData[];
  const cleanUsername = (username || savedUsername).replace(/^@/, "");

  // Behaves like a real page: nothing behind it scrolls, and Escape leaves the preview.
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto overscroll-contain bg-background"
      role="dialog"
      aria-modal="true"
      aria-label="Profile preview"
    >
      <header className="sticky top-0 z-10 border-b border-border/60 bg-background/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-md items-center justify-between gap-4 px-4 py-3 md:max-w-6xl md:px-8 md:py-4">
          <Brand size="md" wordmarkClassName="text-[1.3rem]" markClassName="h-12 w-12" />
          <button
            type="button"
            onClick={onClose}
            className="pressable inline-flex items-center gap-2 rounded-full border border-border bg-card px-3.5 py-2 text-xs text-foreground hover:border-accent"
          >
            <X className="h-4 w-4" /> Close preview
          </button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-md select-none px-4 pb-16 pt-4 md:max-w-6xl md:px-8 md:pt-8">
        <section className="relative mb-8 rounded-2xl border border-border bg-card p-5">
          <div className="flex items-start gap-4">
            <div inert className="pointer-events-none">
              <AvatarZoom
                emoji={emoji}
                photoUrl={avatarUrl}
                username={cleanUsername}
                premium={plan === "premium"}
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="truncate font-serif text-xl text-foreground">@{cleanUsername}</p>
                {profileDisplayTags(tagSource).map((tag) => {
                  const highlighted = tag === "PremiumThing." || tag === "LabThing.";
                  return (
                    <span
                      key={tag}
                      className={
                        highlighted
                          ? "rounded-full bg-accent/20 px-2 py-0.5 text-[11px] uppercase tracking-widest text-accent"
                          : "rounded-full border border-border px-2 py-0.5 text-[11px] uppercase tracking-widest text-muted-foreground"
                      }
                    >
                      {tag}
                    </span>
                  );
                })}
              </div>
              <p className="mt-1 text-sm text-muted-foreground">{displayBio(bio)}</p>
            </div>
            {/* Mock: reacts to taps like the real button, but does nothing. */}
            <button
              type="button"
              aria-label="More actions (preview only)"
              onClick={() => {}}
              className="pressable rounded-full p-2 text-muted-foreground hover:text-foreground"
            >
              <MoreHorizontal className="h-5 w-5" />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2">
            <PreviewStat value={things.length} label="Public Things" />
            <PreviewStat value={publicProfile?.rare_thing_count ?? 0} label="Rare Things" accent />
            <PreviewStat value={publicProfile?.follower_count ?? 0} label="Watchers" />
            <PreviewStat value={publicProfile?.following_count ?? 0} label="Watching" />
          </div>

          {/* Mock: reacts to taps like the real button, but does nothing. */}
          <button
            type="button"
            onClick={() => {}}
            className="pressable mt-5 flex w-full items-center justify-center gap-2 rounded-full border border-border bg-background px-4 py-3 text-sm text-foreground hover:border-accent"
          >
            <Eye className="h-4 w-4" /> Keep an eye on
          </button>
        </section>

        <h2 className="brand-mark text-3xl text-foreground">
          Public Things<span className="dot">.</span>
        </h2>
        <div inert className="pointer-events-none mt-4 flex flex-col gap-4">
          {isLoading && (
            <div className="h-44 animate-pulse rounded-2xl border border-border bg-card" />
          )}
          {!isLoading && things.length === 0 && (
            <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
              Nothing public yet. Anonymous Things never show on your profile.
            </p>
          )}
          {things.map((thing) => (
            <ThingCard key={thing.id} thing={thing} />
          ))}
        </div>
        <p className="mt-8 flex items-center justify-center gap-2 text-center text-[11px] uppercase tracking-widest text-muted-foreground">
          <Eye className="h-3.5 w-3.5" /> How others see your profile
        </p>
      </main>
    </div>
  );
}

function PreviewStat({ value, label, accent }: { value: number; label: string; accent?: boolean }) {
  return (
    <div className="rounded-xl border border-border bg-background p-3">
      <p
        className={
          accent
            ? "font-serif text-2xl text-[color:var(--rare)]"
            : "font-serif text-2xl text-foreground"
        }
      >
        {value}
      </p>
      <p className="text-[11px] uppercase tracking-widest text-muted-foreground">{label}</p>
    </div>
  );
}
