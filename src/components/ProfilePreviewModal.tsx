import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Eye, X } from "lucide-react";
import { AvatarZoom } from "@/components/AvatarZoom";
import { Brand } from "@/components/Brand";
import { getPublicProfile } from "@/lib/api/me.functions";
import { profileDisplayTags } from "@/lib/test-user";
import { displayBio } from "@/lib/profile-display";
import { relativeTime } from "@/lib/thing-helpers";

type PreviewThing = {
  id: string;
  simplified_text: string;
  total_votes: number;
  similarity_score: number;
  created_at: string;
};

type PreviewProfile = Parameters<typeof profileDisplayTags>[0];

/**
 * Read-only view of the profile exactly as other people see it, using the
 * (possibly unsaved) username and bio from the edit form.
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
  const things = (data?.things ?? []) as unknown as PreviewThing[];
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

      <main className="mx-auto w-full max-w-md px-4 pb-16 pt-4 md:max-w-6xl md:px-8 md:pt-8">
        <p className="mb-4 flex items-center gap-2 text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
          <Eye className="h-3.5 w-3.5" /> How others see your profile
        </p>

        <section className="relative mb-8 rounded-2xl border border-border bg-card p-5">
          <div className="flex items-start gap-4">
            <AvatarZoom
              emoji={emoji}
              photoUrl={avatarUrl}
              username={cleanUsername}
              premium={plan === "premium"}
            />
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
                          ? "rounded-full bg-accent/20 px-2 py-0.5 text-[10px] uppercase tracking-widest text-accent"
                          : "rounded-full border border-border px-2 py-0.5 text-[10px] uppercase tracking-widest text-muted-foreground"
                      }
                    >
                      {tag}
                    </span>
                  );
                })}
              </div>
              <p className="mt-1 text-sm text-muted-foreground">{displayBio(bio)}</p>
            </div>
          </div>
          <div className="mt-5 grid grid-cols-3 gap-2 border-t border-border pt-4">
            <PreviewStat value={publicProfile?.follower_count ?? 0} label="watchers" />
            <PreviewStat value={publicProfile?.following_count ?? 0} label="watching" />
            <PreviewStat value={publicProfile?.rare_thing_count ?? 0} label="rare things" />
          </div>
          <div
            aria-hidden="true"
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-full border border-border bg-background px-4 py-3 text-sm text-foreground"
          >
            <Eye className="h-4 w-4" /> Keep an eye on
          </div>
          <p className="mt-3 text-center text-[10px] uppercase tracking-widest text-muted-foreground">
            you&apos;ll hear when they drop something new
          </p>
        </section>

        <h2 className="brand-mark text-3xl text-foreground">
          Public Things<span className="dot">.</span>
        </h2>
        <div className="mt-4 flex flex-col gap-4">
          {isLoading && (
            <div className="h-44 animate-pulse rounded-2xl border border-border bg-card" />
          )}
          {!isLoading && things.length === 0 && (
            <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
              Nothing public yet. Anonymous Things never show on your profile.
            </p>
          )}
          {things.map((thing) => (
            <article key={thing.id} className="rounded-2xl border border-border bg-card p-5">
              <h3 className="font-serif text-xl italic leading-snug text-foreground">
                {thing.simplified_text}
              </h3>
              <p className="mt-4 text-xs text-muted-foreground">
                {thing.total_votes > 0
                  ? `${thing.total_votes} ${thing.total_votes === 1 ? "vote" : "votes"}`
                  : "no votes yet"}
                {" · "}
                {relativeTime(thing.created_at)}
              </p>
            </article>
          ))}
        </div>
        <p className="mt-8 text-center text-[10px] uppercase tracking-widest text-muted-foreground">
          Preview only · buttons here don&apos;t do anything
        </p>
      </main>
    </div>
  );
}

function PreviewStat({ value, label }: { value: number; label: string }) {
  return (
    <div className="rounded-xl border border-border bg-background p-3">
      <p className="font-serif text-2xl text-foreground">{value}</p>
      <p className="text-[10px] uppercase tracking-widest text-muted-foreground">{label}</p>
    </div>
  );
}
