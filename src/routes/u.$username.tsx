import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { Ban, Eye, EyeOff, Flag, MoreHorizontal } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ThingCard, type ThingCardData } from "@/components/ThingCard";
import { getPublicProfile } from "@/lib/api/me.functions";
import { blockUser, followUser, unblockUser, unfollowUser } from "@/lib/api/social.functions";
import { reportTarget } from "@/lib/api/things.functions";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";
import { AvatarZoom } from "@/components/AvatarZoom";
import { profileDisplayTags } from "@/lib/test-user";
import { displayBio } from "@/lib/profile-display";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ProfileSkeleton } from "@/components/ThingCardSkeleton";

export const Route = createFileRoute("/u/$username")({
  head: ({ params }) => ({
    meta: [
      { title: `@${params.username} · SameThing.` },
      { name: "description", content: `Public things from @${params.username} on SameThing.` },
    ],
  }),
  component: PublicProfilePage,
});

type PublicProfile = {
  id: string;
  username: string;
  emoji: string;
  avatar_url?: string | null;
  bio: string | null;
  plan: string;
  rare_thing_count: number;
  follower_count: number;
  following_count: number;
  watching: boolean;
  blocked: boolean;
  is_test_user?: boolean | null;
  test_user_until?: string | null;
  test_user_label?: string | null;
};

function PublicProfilePage() {
  const { username } = Route.useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const fetchProfile = useServerFn(getPublicProfile);
  const follow = useServerFn(followUser);
  const unfollow = useServerFn(unfollowUser);
  const block = useServerFn(blockUser);
  const unblock = useServerFn(unblockUser);
  const report = useServerFn(reportTarget);
  const [watchingOverride, setWatchingOverride] = useState<boolean | null>(null);
  const [watchingBusy, setWatchingBusy] = useState(false);
  const [reportProfileOpen, setReportProfileOpen] = useState(false);
  const [profileReportReason, setProfileReportReason] = useState("");
  const [profileReportOther, setProfileReportOther] = useState(false);
  const [profileReportBusy, setProfileReportBusy] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["public-profile", username],
    queryFn: () => fetchProfile({ data: { username } }),
  });

  const profile = data?.profile as PublicProfile | null | undefined;
  const things = (data?.things ?? []) as unknown as ThingCardData[];
  const isSelf = Boolean(user && profile && user.id === profile.id);
  const isWatching = watchingOverride ?? Boolean(profile?.watching);
  const [watchHint, setWatchHint] = useState(false);

  useEffect(() => {
    if (!watchHint) return;
    const t = window.setTimeout(() => setWatchHint(false), 4000);
    return () => window.clearTimeout(t);
  }, [watchHint]);

  useEffect(() => {
    setWatchingOverride(null);
  }, [profile?.id, profile?.watching]);

  const toggleWatching = async () => {
    if (!profile || watchingBusy) return;
    if (!user) {
      void navigate({ to: "/auth" });
      return;
    }
    const nextWatching = !isWatching;
    setWatchingOverride(nextWatching);
    setWatchingBusy(true);
    const result = nextWatching
      ? await follow({ data: { user_id: profile.id } })
      : await unfollow({ data: { user_id: profile.id } });
    setWatchingBusy(false);
    if (result.error) {
      setWatchingOverride(null);
      toast.error(result.error);
      return;
    }
    setWatchHint(nextWatching);
    queryClient.setQueryData(["public-profile", username], (current: typeof data) => {
      if (!current?.profile) return current;
      return {
        ...current,
        profile: {
          ...current.profile,
          watching: nextWatching,
          follower_count: Math.max(
            0,
            Number(current.profile.follower_count ?? 0) + (nextWatching ? 1 : -1),
          ),
        },
      };
    });
  };

  const reportProfile = () => {
    if (!profile) return;
    if (!user) {
      void navigate({ to: "/auth" });
      return;
    }
    setProfileReportReason("");
    setProfileReportOther(false);
    setReportProfileOpen(true);
  };

  const submitProfileReport = async (reason = profileReportReason.trim()) => {
    if (!profile || !reason) return;
    setProfileReportBusy(true);
    const result = await report({
      data: { target_type: "user", target_id: profile.id, reason },
    });
    setProfileReportBusy(false);
    if (result.error) toast.error(result.error);
    else {
      setReportProfileOpen(false);
      toast.success("Profile reported. Thanks for keeping SameThing safe.");
    }
  };

  const toggleBlock = async () => {
    if (!profile) return;
    if (!user) {
      void navigate({ to: "/auth" });
      return;
    }
    const result = profile.blocked
      ? await unblock({ data: { user_id: profile.id } })
      : await block({ data: { user_id: profile.id } });
    if (result.error) {
      toast.error(result.error);
      return;
    }
    await queryClient.invalidateQueries({ queryKey: ["public-profile", username] });
  };

  return (
    <AppShell>
      <h1 className="sr-only">@{username}</h1>
      {isLoading && <ProfileSkeleton />}
      {!isLoading && !profile && (
        <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          No one with that name.{" "}
          <Link to="/" className="text-accent">
            Back home
          </Link>
        </p>
      )}
      {profile && (
        <>
          <section className="relative mb-8 rounded-2xl border border-border bg-card p-5">
            <div className="flex items-start gap-4">
              <AvatarZoom
                emoji={profile.emoji}
                photoUrl={profile.avatar_url}
                username={profile.username}
                premium={profile.plan === "premium"}
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate font-serif text-xl text-foreground">@{profile.username}</p>
                  {profileDisplayTags(profile).map((tag) => {
                    const isLabTag = tag === "LabThing.";
                    const isPremiumTag = tag === "PremiumThing.";
                    return (
                      <span
                        key={tag}
                        className={
                          isLabTag || isPremiumTag
                            ? "rounded-full bg-accent/20 px-2 py-0.5 text-[11px] uppercase tracking-widest text-accent"
                            : "rounded-full border border-border px-2 py-0.5 text-[11px] uppercase tracking-widest text-muted-foreground"
                        }
                      >
                        {tag}
                      </span>
                    );
                  })}
                </div>
                <p className="mt-1 text-sm text-muted-foreground">{displayBio(profile.bio)}</p>
              </div>
              {!isSelf && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      aria-label="Profile actions"
                      className="rounded-full p-2 text-muted-foreground transition-[color,background-color,transform] hover:scale-105 hover:bg-secondary hover:text-foreground active:scale-95 motion-reduce:transform-none"
                    >
                      <MoreHorizontal className="h-5 w-5" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="end"
                    className="w-52 rounded-2xl border-destructive/50 p-1 shadow-2xl motion-reduce:animate-none motion-reduce:duration-0"
                  >
                    <DropdownMenuItem
                      onSelect={() => void toggleBlock()}
                      className="rounded-xl px-3 py-3 text-destructive transition-transform hover:translate-x-0.5 focus:translate-x-0.5 focus:bg-destructive/10 focus:text-destructive motion-reduce:transform-none"
                    >
                      <Ban className="h-4 w-4" /> {profile.blocked ? "Unblock" : "Block"}
                    </DropdownMenuItem>
                    {!profile.blocked && (
                      <>
                        <DropdownMenuSeparator className="my-1" />
                        <DropdownMenuItem
                          onSelect={() => void reportProfile()}
                          className="rounded-xl px-3 py-3 text-muted-foreground transition-transform hover:translate-x-0.5 focus:translate-x-0.5 motion-reduce:transform-none"
                        >
                          <Flag className="h-4 w-4" /> Report profile
                        </DropdownMenuItem>
                      </>
                    )}
                    <p className="px-3 pb-2 text-[11px] leading-relaxed text-muted-foreground">
                      Blocking hides their Things and removes the watch relationship.
                    </p>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <ProfileStat value={things.length} label="Public Things" />
              <ProfileStat value={profile.rare_thing_count} label="Rare Things" accent />
              <ProfileStat
                value={profile.follower_count}
                label="Watchers"
                to="followers"
                username={profile.username}
              />
              <ProfileStat
                value={profile.following_count}
                label="Watching"
                to="following"
                username={profile.username}
              />
            </div>

            {!isSelf && !profile.blocked && (
              <>
                <button
                  type="button"
                  disabled={watchingBusy}
                  aria-pressed={isWatching}
                  onClick={() => void toggleWatching()}
                  className={cn(
                    "mt-5 flex w-full items-center justify-center gap-2 rounded-full border px-4 py-3 text-sm transition-[color,background-color,border-color,transform] hover:scale-[1.01] active:scale-[0.99] motion-reduce:transform-none disabled:cursor-wait disabled:opacity-60",
                    isWatching
                      ? "border-accent/60 bg-accent/10 text-accent"
                      : "border-border bg-background text-foreground hover:border-accent/60",
                  )}
                >
                  <span className="relative grid h-4 w-4 place-items-center" aria-hidden="true">
                    <Eye
                      className={cn(
                        "absolute h-4 w-4 transition-opacity",
                        isWatching ? "opacity-0" : "opacity-100",
                      )}
                    />
                    <EyeOff
                      className={cn(
                        "absolute h-4 w-4 transition-opacity",
                        isWatching ? "opacity-100" : "opacity-0",
                      )}
                    />
                  </span>
                  <span className={cn(isWatching ? "hidden" : "inline")}>Keep an eye on</span>
                  <span className={cn(isWatching ? "inline" : "hidden")}>Watching</span>
                </button>
                {watchHint && (
                  <p
                    role="status"
                    className="mt-3 text-center text-[11px] uppercase tracking-widest text-muted-foreground"
                  >
                    you&apos;ll hear when they drop something new
                  </p>
                )}
              </>
            )}
            {profile.blocked && !isSelf && (
              <p className="mt-5 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-center text-sm text-muted-foreground">
                This profile is blocked.
              </p>
            )}
          </section>

          {reportProfileOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm">
              <div className="w-full max-w-md rounded-3xl border border-border bg-card p-6 text-foreground shadow-2xl">
                <h2 className="font-serif text-2xl font-normal">Report this profile</h2>
                <p className="mt-3 text-sm leading-5 text-muted-foreground">
                  Choose the reason that best describes the problem.
                </p>
                {!profileReportOther ? (
                  <>
                    <div className="mt-4 space-y-1">
                      {[
                        { key: "harmful", label: "Harmful / violence" },
                        { key: "spam", label: "Spam" },
                        { key: "hate", label: "Hate speech" },
                        { key: "sexual", label: "Sexual content" },
                        { key: "self-harm risk", label: "Self-harm risk" },
                        { key: "other", label: "Other" },
                      ].map((reason) => (
                        <button
                          key={reason.key}
                          type="button"
                          disabled={profileReportBusy}
                          onClick={() => {
                            if (reason.key === "other") {
                              setProfileReportOther(true);
                              setProfileReportReason("");
                            } else {
                              void submitProfileReport(reason.key);
                            }
                          }}
                          className="block w-full rounded-xl px-3 py-2.5 text-left text-sm text-foreground hover:bg-secondary disabled:opacity-50"
                        >
                          {reason.label}
                        </button>
                      ))}
                    </div>
                    <div className="mt-4 flex justify-end">
                      <button
                        type="button"
                        disabled={profileReportBusy}
                        onClick={() => setReportProfileOpen(false)}
                        className="rounded-full border border-border px-4 py-2.5 text-sm text-muted-foreground transition-colors hover:bg-secondary disabled:opacity-50"
                      >
                        Cancel
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <textarea
                      autoFocus
                      value={profileReportReason}
                      onChange={(event) => setProfileReportReason(event.target.value)}
                      rows={4}
                      placeholder="Reason for reporting…"
                      className="mt-4 w-full rounded-2xl border border-border bg-background px-3 py-3 text-sm leading-5 outline-none focus:border-accent"
                    />
                    <div className="mt-4 flex justify-start gap-2">
                      <button
                        type="button"
                        disabled={profileReportBusy || !profileReportReason.trim()}
                        onClick={() => void submitProfileReport()}
                        className="rounded-full bg-accent px-4 py-2.5 text-sm text-accent-foreground disabled:opacity-50"
                      >
                        {profileReportBusy ? "Reporting…" : "Submit report"}
                      </button>
                      <button
                        type="button"
                        disabled={profileReportBusy}
                        onClick={() => setReportProfileOpen(false)}
                        className="rounded-full border border-border px-4 py-2.5 text-sm text-muted-foreground hover:bg-secondary disabled:opacity-50"
                      >
                        Cancel
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          <h2 className="brand-mark text-3xl text-foreground">
            Public Things<span className="dot">.</span>
          </h2>
          <div className="mt-4 flex flex-col gap-4">
            {things.length === 0 && (
              <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
                {profile.blocked
                  ? "Things are hidden while this profile is blocked."
                  : "Nothing public yet."}
              </p>
            )}
            {things.map((thing) => (
              <ThingCard key={thing.id} thing={thing} />
            ))}
          </div>
        </>
      )}
    </AppShell>
  );
}

function ProfileStat({
  value,
  label,
  to,
  username,
  accent,
}: {
  value: number;
  label: string;
  to?: "followers" | "following";
  username?: string;
  accent?: boolean;
}) {
  const content = (
    <>
      <p
        className={cn(
          "font-serif text-2xl",
          accent ? "text-[color:var(--rare)]" : "text-foreground",
        )}
      >
        {value}
      </p>
      <p className="text-[11px] uppercase tracking-widest text-muted-foreground">{label}</p>
    </>
  );
  if (!to || !username) {
    return <div className="rounded-xl border border-border bg-background p-3">{content}</div>;
  }
  return (
    <Link
      to="/connections/$username"
      params={{ username }}
      search={{ list: to }}
      className="rounded-xl border border-border bg-background p-3 transition-colors hover:border-accent/50 hover:bg-secondary/30"
    >
      {content}
    </Link>
  );
}
