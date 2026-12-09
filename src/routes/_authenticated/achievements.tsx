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
  Loader2,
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

  // Returns true when the reward was granted. Refetching is deferred to `settleClaims`
  // so the row stays mounted while its ash animation plays.
  const claimTask = async (key: string): Promise<boolean> => {
    try {
      const result = await claim({ data: { key } });
      if (!result.ok) {
        toast.error(result.error);
        return false;
      }
      toast.success(`+${result.reward} Same Credits`);
      return true;
    } catch {
      toast.error("Couldn’t claim that reward. Please try again.");
      return false;
    }
  };

  const settleClaims = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["achievements"] }),
      refreshProfile(),
    ]);
  };

  const items = (data?.items ?? []) as AchievementItem[];
  const oneTime = items.filter((item) => item.cadence === "one_time" && !item.claimed);
  const daily = [...items.filter((item) => item.cadence === "daily")].sort(
    (a, b) => Number(a.completed) - Number(b.completed),
  );
  const weekly = [...items.filter((item) => item.cadence === "weekly")].sort(
    (a, b) => Number(a.completed) - Number(b.completed),
  );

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
          <div className="mt-8 flex justify-center text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
        ) : (
          <>
            <AchievementSection
              title="First times"
              items={oneTime}
              onClaim={claimTask}
              onSettled={settleClaims}
            />
            <AchievementSection
              title="Every day"
              items={daily}
              onClaim={claimTask}
              onSettled={settleClaims}
            />
            <AchievementSection
              title="This week"
              items={weekly}
              onClaim={claimTask}
              onSettled={settleClaims}
            />
          </>
        )}
        <p className="mt-5 text-center text-[11px] leading-relaxed text-muted-foreground">
          Same Credits are kept server-side and can’t be claimed twice in the same task cycle.
        </p>
      </AppShell>
    </OnboardingGate>
  );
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

const ASH_MS = 1500;

type AshParticle = {
  id: number;
  x: number;
  y: number;
  size: number;
  round: boolean;
  color: string;
  dx: number;
  dy: number;
  rot: number;
  delay: number;
  dur: number;
};

const ASH_COLORS = [
  "var(--muted-foreground)",
  "color-mix(in oklab, var(--foreground) 70%, var(--muted-foreground))",
  "color-mix(in oklab, var(--accent) 65%, var(--muted-foreground))",
  "color-mix(in oklab, var(--accent) 90%, transparent)",
  "color-mix(in oklab, var(--muted-foreground) 60%, var(--background))",
];

// Wind blows left → right: particles on the right edge break loose first and every
// particle drifts to the right, with a slight lift and a little turbulence.
function makeAshParticles(count = 52): AshParticle[] {
  return Array.from({ length: count }, (_, id) => {
    const x = Math.random() * 100;
    const y = 8 + Math.random() * 84;
    return {
      id,
      x,
      y,
      size: 2 + Math.random() * 4.5,
      round: Math.random() > 0.45,
      color: ASH_COLORS[Math.floor(Math.random() * ASH_COLORS.length)],
      dx: 150 + Math.random() * 300 + (100 - x) * 1.6,
      dy: -70 + Math.random() * 100,
      rot: (Math.random() - 0.3) * 420,
      delay: Math.round((1 - x / 100) * 520 + Math.random() * 160),
      dur: Math.round(850 + Math.random() * 650),
    };
  });
}

function AshBurst({ particles }: { particles: AshParticle[] }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-10" aria-hidden="true">
      {particles.map((p) => (
        <span
          key={p.id}
          className="ash-particle"
          style={
            {
              left: `${p.x}%`,
              top: `${p.y}%`,
              width: p.size,
              height: p.round ? p.size : p.size * 0.55,
              borderRadius: p.round ? "9999px" : "1px",
              background: p.color,
              "--ash-dx": `${p.dx}px`,
              "--ash-dy": `${p.dy}px`,
              "--ash-rot": `${p.rot}deg`,
              "--ash-delay": `${p.delay}ms`,
              "--ash-dur": `${p.dur}ms`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function AchievementSection({
  title,
  items,
  onClaim,
  onSettled,
}: {
  title: string;
  items: AchievementItem[];
  onClaim: (key: string) => Promise<boolean>;
  onSettled: () => Promise<void>;
}) {
  const [rowDx, setRowDx] = useState<Record<string, number>>({});
  const [ashing, setAshing] = useState<Record<string, AshParticle[]>>({});
  const [returning, setReturning] = useState<Record<string, boolean>>({});
  const busy = useRef<Set<string>>(new Set());

  const startClaim = async (item: AchievementItem) => {
    if (busy.current.has(item.key)) return;
    busy.current.add(item.key);
    const startedAt = Date.now();
    setAshing((current) => ({ ...current, [item.key]: makeAshParticles() }));
    const ok = await onClaim(item.key);
    if (!ok) {
      setAshing((current) => {
        const { [item.key]: _removed, ...rest } = current;
        return rest;
      });
      setRowDx((current) => ({ ...current, [item.key]: 0 }));
      busy.current.delete(item.key);
      return;
    }
    await sleep(Math.max(0, ASH_MS - (Date.now() - startedAt)));
    await onSettled();
    setRowDx((current) => ({ ...current, [item.key]: 0 }));
    setReturning((current) => ({ ...current, [item.key]: true }));
    setAshing((current) => {
      const { [item.key]: _removed, ...rest } = current;
      return rest;
    });
    busy.current.delete(item.key);
    setTimeout(
      () =>
        setReturning((current) => {
          const { [item.key]: _removed, ...rest } = current;
          return rest;
        }),
      400,
    );
  };

  const startX = useRef<number | null>(null);
  const activeKey = useRef<string | null>(null);
  const dragging = useRef(false);

  const onPointerDown = (item: AchievementItem) => (event: React.PointerEvent<HTMLElement>) => {
    if (!item.claimable || ashing[item.key]) return;
    startX.current = event.clientX;
    activeKey.current = item.key;
    dragging.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (item: AchievementItem) => (event: React.PointerEvent<HTMLElement>) => {
    if (!dragging.current || activeKey.current !== item.key || startX.current === null) return;
    if (ashing[item.key]) return;
    setRowDx((current) => ({
      ...current,
      [item.key]: Math.max(0, event.clientX - startX.current!),
    }));
  };
  const onPointerUp = (item: AchievementItem) => async (event: React.PointerEvent<HTMLElement>) => {
    if (!dragging.current || activeKey.current !== item.key) return;
    dragging.current = false;
    startX.current = null;
    activeKey.current = null;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    const dx = rowDx[item.key] ?? 0;
    if (item.claimable && dx > 96) {
      void startClaim(item); // the card stays where it was dropped and turns to ash
      return;
    }
    setRowDx((current) => ({ ...current, [item.key]: 0 }));
  };

  return (
    <section className="mt-5" style={{ overflowX: "clip" }}>
      <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">{title}</p>
      <div className="mt-2 space-y-2">
        {!items.length && (
          <p className="rounded-2xl border border-dashed border-border bg-card/40 px-4 py-5 text-center text-sm text-muted-foreground">
            {title === "First times"
              ? "All first-time achievements are complete."
              : "No active tasks right now."}
          </p>
        )}
        {items.map((item) => {
          const dx = rowDx[item.key] ?? 0;
          const burst = ashing[item.key];
          return (
            <div
              key={item.key}
              className={`relative ${returning[item.key] ? "ash-row-return" : ""}`}
            >
              {burst && <AshBurst particles={burst} />}
              <div
                className={`relative overflow-hidden rounded-2xl ${burst ? "ash-card-out" : ""}`}
              >
                {item.claimable && (
                  <div className="absolute inset-0 bg-accent/10" aria-hidden="true" />
                )}
                <article
                  className={`relative flex items-center gap-3 rounded-2xl border p-3 transition-colors ${item.claimable ? "border-accent/50 bg-accent/5" : "border-border bg-card"}`}
                  style={{
                    transform: `translateX(${dx}px)`,
                    transition:
                      dx === 0 || dx > 96
                        ? "transform 180ms cubic-bezier(0.23, 1, 0.32, 1)"
                        : "none",
                    touchAction: item.claimable ? "pan-y" : undefined,
                  }}
                  onPointerDown={onPointerDown(item)}
                  onPointerMove={onPointerMove(item)}
                  onPointerUp={(event) => void onPointerUp(item)(event)}
                  onPointerCancel={(event) => void onPointerUp(item)(event)}
                >
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-background font-serif text-lg text-accent">
                    <AchievementIcon iconKey={item.iconKey} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 items-center gap-2">
                      <p className="truncate text-sm font-medium text-foreground">{item.title}</p>
                      {item.difficulty && (
                        <span className="shrink-0 rounded-full border border-border px-1.5 py-0.5 text-[9px] uppercase tracking-widest text-muted-foreground">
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
                      onClick={(event) => {
                        event.stopPropagation();
                        void startClaim(item);
                      }}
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
            </div>
          );
        })}
      </div>
    </section>
  );
}
