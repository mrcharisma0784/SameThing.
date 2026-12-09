import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getFeed } from "@/lib/api/feed.functions";
import { AppShell } from "@/components/AppShell";
import { OnboardingGate } from "@/components/OnboardingGate";
import { ThingCard, type ThingCardData } from "@/components/ThingCard";
import { FeedSkeleton, ThingCardSkeleton } from "@/components/ThingCardSkeleton";
import { QuoteOfTheDay } from "@/components/QuoteOfTheDay";
import { useAuth } from "@/hooks/use-auth";
import { TAGS } from "@/lib/thing-helpers";
import { Brand } from "@/components/Brand";
import { PublicLanding } from "@/components/PublicLanding";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { getSiteUrl } from "@/lib/site-url";
import { LANGUAGES } from "@/lib/languages";
import { ChevronRight } from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [{ property: "og:url", content: getSiteUrl("/") }],
    links: [{ rel: "canonical", href: getSiteUrl("/") }],
  }),
  component: FeedPage,
});

type FilterKey = "new" | "trending" | "watching";
const FILTERS: FilterKey[] = ["new", "trending", "watching"];
const FILTER_STORAGE_KEY = "feed:filter";
const FEED_PAGE_SIZE = 20;

function readStoredFilter(): FilterKey {
  if (typeof window === "undefined") return "new";
  try {
    const stored = localStorage.getItem(FILTER_STORAGE_KEY);
    return FILTERS.includes(stored as FilterKey) ? (stored as FilterKey) : "new";
  } catch {
    return "new";
  }
}

function FeedPage() {
  const { user, profile, loading } = useAuth();

  if (loading) return <LandingLoading />;
  if (!user) return <PublicLanding />;

  return <AuthenticatedFeedPage profile={profile} />;
}

function LandingLoading() {
  return (
    <div className="grid min-h-dvh place-items-center bg-background px-6 text-foreground">
      <div className="text-center">
        <Brand size="lg" />
        <div className="mt-5 flex justify-center gap-1.5" aria-label="Loading">
          <span className="ai-dot" />
          <span className="ai-dot" />
          <span className="ai-dot" />
        </div>
      </div>
    </div>
  );
}

function AuthenticatedFeedPage({ profile }: { profile: ReturnType<typeof useAuth>["profile"] }) {
  const qc = useQueryClient();
  const feed = useServerFn(getFeed);
  const [filter, setFilter] = useState<FilterKey>(readStoredFilter);
  const [tag, setTag] = useState<string | null>(null);
  const [tagsExpanded, setTagsExpanded] = useState(false);
  const tagSwipeStart = useRef<{ x: number; y: number } | null>(null);
  const tagSwipeHandled = useRef(false);
  const languageSwipeStart = useRef<{ x: number; y: number } | null>(null);
  const languageSwipeHandled = useRef(false);
  const previewTimers = useRef<number[]>([]);
  const previewActive = useRef(false);
  const [langScope, setLangScope] = useState<string>(() => {
    if (typeof window === "undefined") return "mine";
    const stored = localStorage.getItem("feed:langScope");
    return stored === "all" || stored === "mine" || LANGUAGES.some((item) => item.code === stored)
      ? (stored as string)
      : "mine";
  });
  const [languageExpanded, setLanguageExpanded] = useState(false);

  const finishPreviewOnInteraction = () => {
    if (!previewActive.current) return;
    previewActive.current = false;
    previewTimers.current.forEach(window.clearTimeout);
    previewTimers.current = [];
    try {
      localStorage.setItem(`samething:feed-selector-preview:${profile?.id ?? "guest"}`, "done");
    } catch {
      // The preview can still be safely interrupted when storage is unavailable.
    }
  };

  useEffect(() => {
    if (!profile?.onboarded_at || !profile.demographics_completed_at) return;
    const seenKey = `samething:feed-selector-preview:${profile.id ?? "guest"}`;
    try {
      if (localStorage.getItem(seenKey)) return;
    } catch {
      // Continue with the preview even when storage is unavailable.
    }

    previewActive.current = true;
    previewTimers.current = [
      window.setTimeout(() => setLanguageExpanded(true), 350),
      window.setTimeout(() => setLanguageExpanded(false), 1450),
      window.setTimeout(() => setTagsExpanded(true), 1900),
      window.setTimeout(() => setTagsExpanded(false), 3000),
      window.setTimeout(() => {
        previewActive.current = false;
        previewTimers.current = [];
        try {
          localStorage.setItem(seenKey, "done");
        } catch {
          // Storage is optional; this preview remains one-time when available.
        }
      }, 3550),
    ];
    return () => {
      previewTimers.current.forEach(window.clearTimeout);
      previewTimers.current = [];
      previewActive.current = false;
    };
  }, [profile?.demographics_completed_at, profile?.id, profile?.onboarded_at]);

  useEffect(() => {
    if (typeof window !== "undefined") localStorage.setItem("feed:langScope", langScope);
  }, [langScope]);

  useEffect(() => {
    try {
      localStorage.setItem(FILTER_STORAGE_KEY, filter);
    } catch {
      // Remembering the last filter is optional when storage is unavailable.
    }
  }, [filter]);

  const language =
    langScope === "all" ? "all" : langScope === "mine" ? profile?.language || "all" : langScope;
  const languageLabel =
    language === "all"
      ? "global"
      : LANGUAGES.find((item) => item.code === language)?.label || language;
  const feedTags = (profile?.feed_tags?.length ? profile.feed_tags : [...TAGS]) as string[];

  const {
    data,
    isLoading,
    isError,
    isFetchNextPageError,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
  } = useInfiniteQuery({
    queryKey: ["feed", filter, language, tag],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      feed({ data: { filter, language, tag, cursor: pageParam, limit: FEED_PAGE_SIZE } }),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    // Switching back to a filter you just left should feel instant.
    staleTime: 20_000,
  });

  // Realtime: refetching every loaded page is costly, so only react to changes that alter
  // the list (new, removed or hidden Things), and batch bursts into one refetch.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const scheduleRefresh = () => {
      if (timer) return;
      timer = setTimeout(() => {
        timer = null;
        void qc.invalidateQueries({ queryKey: ["feed"] });
      }, 2500);
    };
    const ch = supabase
      .channel("things-feed")
      .on("postgres_changes", { event: "*", schema: "public", table: "things" }, (payload) => {
        if (payload.eventType === "UPDATE") {
          const next = payload.new as {
            hidden?: boolean;
            safety_flag?: boolean;
            deleted_at?: string | null;
          };
          // Vote/like count updates arrive constantly; they don't change which Things are listed.
          if (!next.hidden && !next.safety_flag && !next.deleted_at) return;
        }
        scheduleRefresh();
      })
      .subscribe();
    return () => {
      if (timer) clearTimeout(timer);
      void supabase.removeChannel(ch);
    };
  }, [qc]);

  // Pages can overlap (a Boosted Thing is shown on top of page 1 and again in its time slot).
  const things = useMemo(() => {
    const seen = new Set<string>();
    const list: ThingCardData[] = [];
    for (const page of data?.pages ?? []) {
      for (const item of page.things as ThingCardData[]) {
        if (seen.has(item.id)) continue;
        seen.add(item.id);
        list.push(item);
      }
    }
    return list;
  }, [data]);
  const featured = things[0];
  const rest = things.slice(1);

  // Load the next page shortly before the end of the list scrolls into view.
  const sentinelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasNextPage || isFetchNextPageError) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !isFetchingNextPage) void fetchNextPage();
      },
      { rootMargin: "800px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage, things.length]);

  const heading = useMemo(() => {
    if (filter === "trending") return "Trending.";
    if (filter === "watching") return "Watching.";
    return "Today.";
  }, [filter]);

  return (
    <OnboardingGate>
      <AppShell>
        <div className="md:mx-auto md:max-w-4xl lg:max-w-5xl">
          <div className="mb-7">
            <QuoteOfTheDay />
          </div>

          <section className="mb-5">
            <h1 className="brand-mark text-5xl text-foreground">
              {heading.replace(".", "")}
              <span className="dot">.</span>
            </h1>
            <div className="mt-2 flex min-w-0 flex-nowrap items-center gap-2 overflow-hidden">
              <span className="inline-flex shrink-0 items-center rounded-full border border-border bg-card px-3 py-1.5 text-xs tracking-wide text-muted-foreground">
                {things.length}
                {hasNextPage ? "+" : ""} {things.length === 1 && !hasNextPage ? "thing" : "things"}
              </span>
              <div
                className={cn(
                  "flex min-w-0 items-center gap-1.5 overflow-hidden",
                  filter === "watching" && "hidden",
                )}
              >
                <button
                  type="button"
                  onPointerDown={(event) => {
                    finishPreviewOnInteraction();
                    event.currentTarget.setPointerCapture(event.pointerId);
                    languageSwipeStart.current = { x: event.clientX, y: event.clientY };
                    languageSwipeHandled.current = false;
                  }}
                  onPointerUp={(event) => {
                    const start = languageSwipeStart.current;
                    languageSwipeStart.current = null;
                    if (
                      start &&
                      event.clientX - start.x > 36 &&
                      Math.abs(event.clientY - start.y) < 28
                    ) {
                      languageSwipeHandled.current = true;
                      setLanguageExpanded(true);
                    }
                  }}
                  onPointerCancel={() => {
                    languageSwipeStart.current = null;
                  }}
                  onClick={() => {
                    if (languageSwipeHandled.current) {
                      languageSwipeHandled.current = false;
                      return;
                    }
                    finishPreviewOnInteraction();
                    setLanguageExpanded((expanded) => !expanded);
                  }}
                  aria-expanded={languageExpanded}
                  aria-label={`Feed language: ${languageLabel}. ${languageExpanded ? "Collapse" : "Change language"}`}
                  className={cn(
                    "inline-flex shrink-0 touch-pan-y items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition-colors",
                    languageExpanded
                      ? "border-accent bg-accent text-accent-foreground"
                      : "border-border bg-card text-muted-foreground hover:text-foreground",
                  )}
                >
                  {languageLabel}
                  <ChevronRight className="h-3 w-3" />
                </button>
                <div
                  aria-hidden={!languageExpanded}
                  className={cn(
                    "no-scrollbar flex shrink-0 items-center gap-1.5 overflow-x-auto overflow-y-hidden transition-[max-width,opacity,transform] duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)]",
                    languageExpanded
                      ? "max-w-[calc(100vw-15rem)] translate-x-0 opacity-100 md:max-w-[34rem]"
                      : "pointer-events-none max-w-0 -translate-x-3 opacity-0",
                  )}
                >
                  {language !== "all" && (
                    <button
                      type="button"
                      tabIndex={languageExpanded ? 0 : -1}
                      onClick={() => {
                        finishPreviewOnInteraction();
                        setLangScope("all");
                        setLanguageExpanded(false);
                      }}
                      className="shrink-0 rounded-full border border-border bg-card px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
                    >
                      global
                    </button>
                  )}
                  {LANGUAGES.filter((item) => item.code !== language).map((item) => (
                    <button
                      key={item.code}
                      type="button"
                      tabIndex={languageExpanded ? 0 : -1}
                      onClick={() => {
                        finishPreviewOnInteraction();
                        setLangScope(item.code);
                        setLanguageExpanded(false);
                      }}
                      className="shrink-0 rounded-full border border-border bg-card px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Filter pills */}
          <div className="no-scrollbar mb-4 flex min-w-0 max-w-full items-center gap-2 overflow-x-auto overflow-y-hidden">
            {FILTERS.map((f) => (
              <button
                key={f}
                onClick={() => {
                  finishPreviewOnInteraction();
                  setFilter(f);
                }}
                className={cn(
                  "shrink-0 rounded-full border px-3 py-1.5 text-xs uppercase tracking-widest transition-colors",
                  filter === f
                    ? "border-accent bg-accent text-accent-foreground"
                    : "border-border bg-card text-muted-foreground hover:text-foreground",
                )}
              >
                {f}
              </button>
            ))}
            <span className="mx-1 self-center text-muted-foreground/40">·</span>
            <div className="flex min-w-0 items-center gap-1.5 overflow-hidden">
              <button
                type="button"
                onPointerDown={(event) => {
                  finishPreviewOnInteraction();
                  event.currentTarget.setPointerCapture(event.pointerId);
                  tagSwipeStart.current = { x: event.clientX, y: event.clientY };
                  tagSwipeHandled.current = false;
                }}
                onPointerUp={(event) => {
                  const start = tagSwipeStart.current;
                  tagSwipeStart.current = null;
                  if (
                    start &&
                    event.clientX - start.x > 36 &&
                    Math.abs(event.clientY - start.y) < 28
                  ) {
                    tagSwipeHandled.current = true;
                    setTagsExpanded(true);
                  }
                }}
                onPointerCancel={() => {
                  tagSwipeStart.current = null;
                }}
                onClick={() => {
                  if (tagSwipeHandled.current) {
                    tagSwipeHandled.current = false;
                    return;
                  }
                  finishPreviewOnInteraction();
                  setTagsExpanded((expanded) => !expanded);
                }}
                aria-expanded={tagsExpanded}
                aria-label={`Feed tag: ${tag ?? "all"}. ${tagsExpanded ? "Collapse tags" : "Show tags"}`}
                className={cn(
                  "inline-flex shrink-0 touch-pan-y items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs lowercase tracking-wide transition-colors",
                  tag === null
                    ? "border-foreground/30 text-foreground"
                    : "border-accent text-accent",
                  tagsExpanded && "bg-accent text-accent-foreground",
                )}
              >
                {tag ?? "all"}
                <ChevronRight className="h-3 w-3" />
              </button>
              <div
                aria-hidden={!tagsExpanded}
                className={cn(
                  "no-scrollbar flex shrink-0 items-center gap-1.5 overflow-x-auto overflow-y-hidden transition-[max-width,opacity,transform] duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)]",
                  tagsExpanded
                    ? "max-w-[calc(100vw-12rem)] translate-x-0 opacity-100 md:max-w-[34rem]"
                    : "pointer-events-none max-w-0 -translate-x-3 opacity-0",
                )}
              >
                {tag !== null && (
                  <button
                    type="button"
                    tabIndex={tagsExpanded ? 0 : -1}
                    onClick={() => {
                      finishPreviewOnInteraction();
                      setTag(null);
                      setTagsExpanded(false);
                    }}
                    className="shrink-0 rounded-full border border-border bg-card px-3 py-1.5 text-xs lowercase text-muted-foreground transition-colors hover:text-foreground"
                  >
                    all
                  </button>
                )}
                {feedTags
                  .filter((t) => t !== tag)
                  .map((t) => (
                    <button
                      key={t}
                      type="button"
                      tabIndex={tagsExpanded ? 0 : -1}
                      onClick={() => {
                        finishPreviewOnInteraction();
                        setTag(t);
                        setTagsExpanded(false);
                      }}
                      className="shrink-0 rounded-full border border-border bg-card px-3 py-1.5 text-xs lowercase text-muted-foreground transition-colors hover:text-foreground"
                    >
                      {t}
                    </button>
                  ))}
              </div>
            </div>
          </div>

          {isLoading && <FeedSkeleton count={4} />}
          {isError && !isFetchNextPageError && things.length === 0 && (
            <p className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
              Couldn't load the feed. Try again in a moment.
            </p>
          )}

          {!isLoading && !isError && things.length === 0 && filter === "watching" && (
            <div className="rounded-2xl border border-border bg-card p-8 text-center">
              <Brand size="lg" />
              <p className="mt-4 font-serif text-xl italic text-foreground">
                Nothing to watch yet.
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                Watch a profile and their Things will show up here.
              </p>
              <button
                type="button"
                onClick={() => setFilter("new")}
                className="mt-4 inline-flex items-center justify-center rounded-full border border-border px-5 py-2 text-sm text-foreground hover:border-accent"
              >
                Back to New
              </button>
            </div>
          )}

          {!isLoading && things.length === 0 && filter !== "watching" && (
            <div className="rounded-2xl border border-border bg-card p-8 text-center">
              <Brand size="lg" />
              <p className="mt-4 font-serif text-xl italic text-foreground">No things yet.</p>
              <p className="mt-1 text-sm text-muted-foreground">Be the first to drop one.</p>
              <Link
                to="/drop"
                className="mt-4 inline-flex items-center justify-center rounded-full bg-accent px-5 py-2 text-sm font-medium text-accent-foreground"
              >
                Drop a Thing
              </Link>
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            {featured && (
              <div className="md:col-span-2">
                <ThingCard thing={featured} featured />
              </div>
            )}
            {rest.map((t) => (
              <ThingCard key={t.id} thing={t} />
            ))}
            {isFetchingNextPage && (
              <>
                <ThingCardSkeleton />
                <ThingCardSkeleton />
              </>
            )}
          </div>

          {isFetchNextPageError && (
            <div className="mt-4 flex items-center justify-center gap-3 rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
              <span>Couldn't load more.</span>
              <button
                type="button"
                onClick={() => void fetchNextPage()}
                className="rounded-full border border-border px-3 py-1.5 text-foreground hover:border-accent"
              >
                Try again
              </button>
            </div>
          )}
          {/* Sentinel for the next page; always rendered so the observer has a target. */}
          <div ref={sentinelRef} aria-hidden="true" className="h-px" />
          {!hasNextPage && things.length > 6 && !isLoading && (
            <p className="mt-6 text-center text-xs uppercase tracking-widest text-muted-foreground">
              You're all caught up.
            </p>
          )}
        </div>
      </AppShell>
    </OnboardingGate>
  );
}
