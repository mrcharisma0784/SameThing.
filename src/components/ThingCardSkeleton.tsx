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
