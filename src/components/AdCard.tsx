import { useState } from "react";
import { ArrowUpRight, Megaphone, X } from "lucide-react";

export type Ad = {
  id: string;
  advertiser: string;
  text: string;
  cta: string;
  url: string;
};

/** A ThingCard-shaped advertisement, always labelled so it is never mistaken for a Thing. */
export function AdCard({ ad }: { ad: Ad }) {
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;
  return (
    <article
      aria-label={`Advertisement from ${ad.advertiser}`}
      className="thing-card relative flex flex-col gap-4 rounded-2xl border border-dashed border-border bg-card p-5"
    >
      <header className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-border bg-background/60 text-muted-foreground">
            <Megaphone className="h-3.5 w-3.5" />
          </span>
          <span className="truncate text-xs text-muted-foreground">{ad.advertiser}</span>
          <span className="shrink-0 rounded-full border border-border px-2 py-0.5 text-[10px] uppercase tracking-widest text-muted-foreground">
            Ad
          </span>
        </div>
        <button
          type="button"
          aria-label="Hide this ad"
          onClick={() => setHidden(true)}
          className="grid h-8 w-8 place-items-center rounded-full text-muted-foreground hover:bg-secondary"
        >
          <X className="h-4 w-4" />
        </button>
      </header>
      <p className="font-serif text-2xl leading-snug text-foreground">{ad.text}</p>
      <a
        href={ad.url}
        target="_blank"
        rel="sponsored noopener noreferrer"
        className="flex items-center justify-center gap-1.5 rounded-full border border-border py-2.5 text-sm text-foreground hover:border-accent/50"
      >
        {ad.cta} <ArrowUpRight className="h-4 w-4" />
      </a>
    </article>
  );
}
