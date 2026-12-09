import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Eye, X } from "lucide-react";
import { ProfileGlyph } from "@/components/ProfileGlyph";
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-background/80 p-2 backdrop-blur-sm sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Profile preview"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-border bg-background p-4 shadow-2xl sm:rounded-3xl">
        <div className="mb-3 flex items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
            <Eye className="h-3.5 w-3.5" /> How others see your profile
          </p>
          <button
            type="button"
            aria-label="Close preview"
            onClick={onClose}
            className="rounded-full p-2 text-muted-foreground hover:bg-secondary hover:text-foreground"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <section className="rounded-2xl border border-border bg-card p-5">
          <div className="flex items-start gap-4">
            <div
              className={`grid h-16 w-16 shrink-0 place-items-center rounded-full border border-accent/50 bg-background text-3xl ${plan === "premium" ? "premium-ring" : ""}`}
            >
              <ProfileGlyph
                value={emoji}
                photoUrl={avatarUrl}
                photoClassName="h-full w-full"
                className="h-8 w-8"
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
          <div className="mt-5 grid grid-cols-3 gap-2 border-t border-border pt-4 text-center">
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
        </section>

        <h3 className="mt-5 px-1 font-serif text-xl italic text-foreground">Things</h3>
        <div className="mt-2 space-y-2">
          {isLoading && (
            <div className="h-20 animate-pulse rounded-2xl border border-border bg-card" />
          )}
          {!isLoading && things.length === 0 && (
            <p className="rounded-2xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
              No public Things yet. Anonymous Things never show on your profile.
            </p>
          )}
          {things.map((thing) => (
            <article key={thing.id} className="rounded-2xl border border-border bg-card p-4">
              <p className="font-serif text-lg italic leading-snug text-foreground">
                {thing.simplified_text}
              </p>
              <p className="mt-2 text-xs text-muted-foreground">
                {thing.total_votes > 0
                  ? `${thing.total_votes} ${thing.total_votes === 1 ? "vote" : "votes"}`
                  : "no votes yet"}
                {" · "}
                {relativeTime(thing.created_at)}
              </p>
            </article>
          ))}
        </div>
        <p className="mt-4 text-center text-[10px] uppercase tracking-widest text-muted-foreground">
          Preview only · nothing here is clickable
        </p>
      </div>
    </div>
  );
}

function PreviewStat({ value, label }: { value: number; label: string }) {
  return (
    <div>
      <p className="font-serif text-2xl text-foreground">{value}</p>
      <p className="text-[10px] uppercase tracking-widest text-muted-foreground">{label}</p>
    </div>
  );
}
