import { cn } from "@/lib/utils";

/** Placeholder shaped like a ThingCard (author row, text, vote buttons) shown while loading. */
export function ThingCardSkeleton({ featured = false }: { featured?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "rounded-2xl border border-border bg-card p-5 motion-safe:animate-pulse",
        featured && "md:col-span-2 md:p-6",
      )}
    >
      <div className="flex items-center gap-2.5">
        <div className="h-8 w-8 shrink-0 rounded-full bg-muted" />
        <div className="h-3 w-24 rounded-full bg-muted" />
        <div className="ml-auto h-3 w-10 rounded-full bg-muted" />
      </div>
      <div className="mt-5 space-y-2.5">
        <div className="h-4 w-11/12 rounded-full bg-muted" />
        <div className="h-4 w-4/5 rounded-full bg-muted" />
        {featured ? <div className="h-4 w-2/3 rounded-full bg-muted" /> : null}
      </div>
      <div className="mt-5 flex gap-1.5">
        <div className="h-5 w-14 rounded-full bg-muted" />
        <div className="h-5 w-12 rounded-full bg-muted" />
      </div>
      <div className="mt-5 grid grid-cols-2 gap-2">
        <div className="h-11 rounded-xl bg-muted" />
        <div className="h-11 rounded-xl bg-muted" />
      </div>
    </div>
  );
}

export function FeedSkeleton({
  count = 3,
  withFeatured = true,
}: {
  count?: number;
  withFeatured?: boolean;
}) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading things"
      className="grid gap-4 md:grid-cols-2"
    >
      {Array.from({ length: count }, (_, index) => (
        <ThingCardSkeleton key={index} featured={withFeatured && index === 0} />
      ))}
    </div>
  );
}

/** Stack of single-column card placeholders (profile tabs, lists of Things). */
export function ThingStackSkeleton({ count = 2 }: { count?: number }) {
  return (
    <div role="status" aria-busy="true" aria-label="Loading" className="flex flex-col gap-4">
      {Array.from({ length: count }, (_, index) => (
        <ThingCardSkeleton key={index} />
      ))}
    </div>
  );
}

/** Rows with an avatar/icon, two text lines and a trailing chip (notifications, lists, history). */
export function ListRowsSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div role="status" aria-busy="true" aria-label="Loading" className="flex flex-col gap-3">
      {Array.from({ length: count }, (_, index) => (
        <div
          key={index}
          aria-hidden="true"
          className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4 motion-safe:animate-pulse"
        >
          <div className="h-10 w-10 shrink-0 rounded-full bg-muted" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="h-3.5 w-2/3 rounded-full bg-muted" />
            <div className="h-3 w-1/3 rounded-full bg-muted" />
          </div>
          <div className="h-5 w-12 shrink-0 rounded-full bg-muted" />
        </div>
      ))}
    </div>
  );
}

/** Profile header card followed by a couple of Thing cards. */
export function ProfileSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading profile" className="space-y-6">
      <div
        aria-hidden="true"
        className="rounded-2xl border border-border bg-card p-5 motion-safe:animate-pulse"
      >
        <div className="flex items-start gap-4">
          <div className="h-16 w-16 shrink-0 rounded-full bg-muted" />
          <div className="min-w-0 flex-1 space-y-2.5">
            <div className="h-5 w-36 rounded-full bg-muted" />
            <div className="h-3 w-52 max-w-full rounded-full bg-muted" />
            <div className="flex gap-1.5 pt-1">
              <div className="h-5 w-14 rounded-full bg-muted" />
              <div className="h-5 w-16 rounded-full bg-muted" />
            </div>
          </div>
        </div>
        <div className="mt-5 grid grid-cols-3 gap-2">
          <div className="h-12 rounded-xl bg-muted" />
          <div className="h-12 rounded-xl bg-muted" />
          <div className="h-12 rounded-xl bg-muted" />
        </div>
      </div>
      <ThingStackSkeleton count={2} />
    </div>
  );
}

/** A Thing/quote detail page: one featured card and a few comment rows. */
export function DetailSkeleton() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading" className="space-y-4">
      <div
        className="h-4 w-20 rounded-full bg-muted motion-safe:animate-pulse"
        aria-hidden="true"
      />
      <ThingCardSkeleton featured />
      <ListRowsSkeleton count={3} />
    </div>
  );
}
