import { useQuery, useQueryClient } from "@tanstack/react-query";
import { SettingsBackLink } from "@/components/SettingsBackLink";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useRef, useState } from "react";
import {
  ArrowLeft,
  Award,
  CalendarHeart,
  Check,
  Clock3,
  Coins,
  Eye,
  Flame,
  Hand,
  Heart,
  Link2,
  LockKeyhole,
  MessageCircle,
  MessageSquare,
  PenLine,
  Quote as QuoteIcon,
  Share2,
  Sparkles,
  UserRound,
  UsersRound,
  Vote,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { OnboardingGate } from "@/components/OnboardingGate";
import { getAchievementOverview, claimAchievement } from "@/lib/api/achievements.functions";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";
import { ListRowsSkeleton } from "@/components/ThingCardSkeleton";

export const Route = createFileRoute("/_authenticated/achievements")({
  head: () => ({
    meta: [
      { title: "Achievements · SameThing." },
      { name: "description", content: "Earn Same Credits by taking part in SameThing." },
    ],
  }),
  component: AchievementsPage,
});

function AchievementsPage() {
  const { profile, refreshProfile } = useAuth();
  const getOverview = useServerFn(getAchievementOverview);
  const claim = useServerFn(claimAchievement);
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["achievements"],
    queryFn: () => getOverview(),
    enabled: Boolean(profile),
    staleTime: 20_000,
  });

  const claimTask = async (key: string): Promise<boolean> => {
    try {
      const result = await claim({ data: { key } });
      if (!result.ok) {
        toast.error(result.error);
        return false;
      }
      toast.success(`+${result.reward} Same Credits`);
      void refreshProfile();
      return true;
    } catch {
      toast.error("Couldn’t claim that reward. Please try again.");
      return false;
    }
  };

  // Called after the ash animation, so the card isn't swapped out mid-animation.
  const refreshAchievements = () => queryClient.invalidateQueries({ queryKey: ["achievements"] });

  const items = (data?.items ?? []) as AchievementItem[];
  // Within each list: finished and waiting to be claimed first, then open tasks, then claimed.
  const rank = (item: AchievementItem) =>
    item.claimed ? 2 : item.claimable || item.completed ? 0 : 1;
  const listFor = (cadence: AchievementItem["cadence"]) =>
    items.filter((item) => item.cadence === cadence).sort((a, b) => rank(a) - rank(b));
  const oneTime = listFor("one_time").filter((item) => !item.claimed);
  const daily = listFor("daily");
  const weekly = listFor("weekly");

  const cycleKeys = currentCycleKeys();

  return (
    <OnboardingGate>
      <AppShell>
        <SettingsBackLink />
        <div className="flex items-end justify-between gap-3">
          <div>
            <h1 className="brand-mark text-3xl text-foreground">
              Achievements<span className="dot">.</span>
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">Small actions. A little more Same.</p>
          </div>
          <div className="flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent/10 px-3 py-1.5 text-sm text-accent">
            <Coins className="h-4 w-4" /> {data?.credits ?? profile?.same_credits ?? 0}
          </div>
        </div>

        {isLoading ? (
          <div className="mt-6">
            <ListRowsSkeleton count={5} />
          </div>
        ) : (
          <>
            <AchievementSection
              title="First times"
              items={oneTime}
              onClaim={claimTask}
              onClaimed={refreshAchievements}
            />
            <AchievementSection
              key={`daily-${cycleKeys.day}`}
              title="Every day"
              items={daily}
              onClaim={claimTask}
              onClaimed={refreshAchievements}
            />
            <AchievementSection
              key={`weekly-${cycleKeys.week}`}
              title="This week"
              items={weekly}
              onClaim={claimTask}
              onClaimed={refreshAchievements}
            />
          </>
        )}
        <p className="mt-5 text-center text-[12px] leading-relaxed text-muted-foreground">
          Same Credits are kept server-side and can’t be claimed twice in the same task cycle.
        </p>
      </AppShell>
    </OnboardingGate>
  );
}

/** UTC day and the Monday that starts the UTC week, matching the server's task cycles. */
function currentCycleKeys() {
  const now = new Date();
  const day = now.toISOString().slice(0, 10);
  const monday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  return { day, week: monday.toISOString().slice(0, 10) };
}

type AchievementItem = {
  key: string;
  title: string;
  description: string;
  reward: number;
  iconKey: string;
  completed: boolean;
  claimed: boolean;
  claimable: boolean;
  cadence: "one_time" | "daily" | "weekly";
  difficulty?: "gentle" | "steady" | "rare" | "legendary";
};

function AchievementIcon({ iconKey }: { iconKey: string }) {
  const icons: Record<string, typeof Award> = {
    sparkles: Sparkles,
    vote: Vote,
    profile: UserRound,
    comment: MessageCircle,
    quote: QuoteIcon,
    feedback: PenLine,
    capsule: Clock3,
    follow: Eye,
    followers: UsersRound,
    share: Share2,
    rare: Award,
    "daily-quote": CalendarHeart,
    "daily-vote": Hand,
    "daily-comment": MessageSquare,
    "daily-thing": Link2,
    like: Heart,
    "weekly-thing": Link2,
    "weekly-vote": Vote,
    "weekly-comment": MessageCircle,
    "weekly-like": Heart,
    "weekly-quote": CalendarHeart,
    "weekly-share": Share2,
    collection: Award,
    signal: Vote,
    thread: MessageCircle,
    spark: Sparkles,
    orbit: UsersRound,
    streak: Flame,
    open: Eye,
    "heart-milestone": Heart,
    "vote-milestone": Vote,
    "comment-milestone": MessageSquare,
    "legend-heart": Award,
    "legend-vote": Vote,
    "legend-comment": MessageCircle,
    "daily-signal": Hand,
    "daily-thread": MessageSquare,
    "daily-duo": Link2,
    "daily-heart": Heart,
    "weekly-stack": Link2,
    "weekly-signal": Vote,
    "weekly-thread": MessageCircle,
    "weekly-heart": Heart,
    "weekly-voice": CalendarHeart,
    "weekly-outward": Share2,
  };
  const Icon = icons[iconKey] ?? Sparkles;
  return <Icon className="h-5 w-5" strokeWidth={1.7} />;
}

const ASH_MS = 1150;

type AshParticle = {
  left: number;
  top: number;
  size: number;
  dx: number;
  dy: number;
  delay: number;
  duration: number;
  accent: boolean;
};

function AshParticles() {
  // Small embers/ash flakes that detach from the card's left edge as it erodes and drift
  // away to the right with the "wind". Generated once when the animation starts.
  const [particles] = useState<AshParticle[]>(() =>
    Array.from({ length: 22 }, () => {
      const left = Math.random() * 78;
      return {
        left,
        top: 8 + Math.random() * 84,
        size: 2 + Math.random() * 3.5,
        dx: 90 + Math.random() * 200,
        dy: -50 + Math.random() * 70,
        // flakes release roughly where the erosion front is
        delay: (left / 100) * ASH_MS * 0.7 + Math.random() * 120,
        duration: 650 + Math.random() * 500,
        accent: Math.random() > 0.55,
      };
    }),
  );
  return (
    <div className="ash-particles pointer-events-none absolute inset-0" aria-hidden="true">
      {particles.map((particle, index) => (
        <span
          key={index}
          className={`ash-particle absolute rounded-full ${particle.accent ? "bg-accent/80" : "bg-muted-foreground/70"}`}
          style={
            {
              left: `${particle.left}%`,
              top: `${particle.top}%`,
              width: `${particle.size}px`,
              height: `${particle.size}px`,
              "--ash-dx": `${particle.dx}px`,
              "--ash-dy": `${particle.dy}px`,
              animationDelay: `${particle.delay}ms`,
              animationDuration: `${particle.duration}ms`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}

function AchievementSection({
  title,
  items,
  onClaim,
  onClaimed,
}: {
  title: string;
  items: AchievementItem[];
  onClaim: (key: string) => Promise<boolean>;
  onClaimed: () => void | Promise<unknown>;
}) {
  const [ashing, setAshing] = useState<Set<string>>(() => new Set());
  const [gone, setGone] = useState<Set<string>>(() => new Set());
  const inFlight = useRef<Set<string>>(new Set());

  const handleClaim = async (key: string) => {
    if (inFlight.current.has(key) || ashing.has(key)) return;
    inFlight.current.add(key);
    try {
      const ok = await onClaim(key);
      if (!ok) return;
      setAshing((current) => new Set(current).add(key));
      window.setTimeout(() => {
        setGone((current) => new Set(current).add(key));
        void onClaimed();
      }, ASH_MS + 150);
    } finally {
      inFlight.current.delete(key);
    }
  };

  const visibleItems = items.filter((item) => !gone.has(item.key));
  // Repeating sections show a "complete" card once every task of the current cycle is claimed.
  // The next day / week brings new unclaimed tasks, so the list comes back by itself.
  const recurringComplete =
    title !== "First times" &&
    items.length > 0 &&
    items.every((item) => item.claimed || gone.has(item.key));
  const completeMessage =
    title === "First times"
      ? "All first-time achievements are complete."
      : title === "Every day"
        ? "All daily tasks are complete. New ones arrive tomorrow."
        : "All weekly tasks are complete. New ones arrive next week.";

  return (
    <section className="mt-5" style={{ overflowX: "clip" }}>
      <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">{title}</p>
      <div className="mt-2 space-y-2">
        {(recurringComplete || !visibleItems.length) && (
          <p className="rounded-2xl border border-dashed border-border bg-card/40 px-4 py-5 text-center text-sm text-muted-foreground">
            {recurringComplete || title === "First times"
              ? completeMessage
              : "No active tasks right now."}
          </p>
        )}
        {!recurringComplete &&
          visibleItems.map((item) => {
            const isAshing = ashing.has(item.key);
            return (
              <div
                key={item.key}
                className={`relative rounded-2xl ${isAshing ? "ash-collapse" : ""}`}
              >
                <div className="min-h-0">
                  <article
                    className={`relative flex items-center gap-3 rounded-2xl border p-3 transition-colors ${item.claimable || isAshing ? "border-accent/50 bg-accent/5" : "border-border bg-card"} ${isAshing ? "ash-away pointer-events-none" : ""}`}
                  >
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-background font-serif text-lg text-accent">
                      <AchievementIcon iconKey={item.iconKey} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 items-center gap-2">
                        <p className="truncate text-sm font-medium text-foreground">{item.title}</p>
                        {item.difficulty && (
                          <span className="shrink-0 rounded-full border border-border px-1.5 py-0.5 text-[10px] uppercase tracking-widest text-muted-foreground">
                            {item.difficulty}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">{item.description}</p>
                    </div>
                    {item.claimed ? (
                      <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                        <Check className="h-3.5 w-3.5 text-accent" /> claimed
                      </span>
                    ) : item.claimable ? (
                      <button
                        type="button"
                        disabled={isAshing}
                        onClick={() => void handleClaim(item.key)}
                        className="shrink-0 rounded-full bg-accent px-3 py-1.5 text-xs font-medium text-accent-foreground transition-transform active:scale-[0.97]"
                      >
                        +{item.reward}
                      </button>
                    ) : item.completed ? (
                      <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                        <Check className="h-3.5 w-3.5" /> done
                      </span>
                    ) : (
                      <LockKeyhole className="h-3.5 w-3.5 shrink-0 text-muted-foreground/60" />
                    )}
                  </article>
                </div>
                {isAshing && <AshParticles />}
              </div>
            );
          })}
      </div>
    </section>
  );
}
