import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";

/**
 * Shared Privacy · Terms · API Terms · FAQ row for public-page footers.
 * Always centered, same order and same spacing everywhere.
 */
export function LegalLinks({ className }: { className?: string }) {
  const linkClass = "px-1 py-1 transition-colors hover:text-foreground";
  return (
    <nav
      aria-label="Legal"
      className={cn(
        "flex w-full items-center justify-center gap-4 sm:gap-6 text-[11px] uppercase tracking-[0.18em] text-muted-foreground",
        className,
      )}
    >
      <Link to="/privacy" search={{ minimal: "true" }} className={linkClass}>
        Privacy
      </Link>
      <Link to="/terms" search={{ minimal: "true" }} className={linkClass}>
        Terms
      </Link>
      <Link to="/research-api-terms" search={{ minimal: "true" }} className={linkClass}>
        API Terms
      </Link>
      <Link to="/faq" search={{ minimal: "true" }} className={linkClass}>
        FAQ
      </Link>
    </nav>
  );
}
