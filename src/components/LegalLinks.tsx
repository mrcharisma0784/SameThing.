import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";

/**
 * Shared Terms · Privacy · Research API · FAQ row for public-page footers.
 * Always centered, same order and same spacing everywhere.
 */
export function LegalLinks({ className }: { className?: string }) {
  const linkClass = "px-1 py-1 transition-colors hover:text-foreground";
  return (
    <nav
      aria-label="Legal"
      className={cn(
        "flex w-full items-center justify-center flex-wrap gap-x-4 gap-y-1 sm:gap-x-6 text-[11px] uppercase tracking-[0.18em] text-muted-foreground",
        className,
      )}
    >
      <Link to="/terms" search={{ minimal: "true" }} className={linkClass}>
        Terms
      </Link>
      <Link to="/privacy" search={{ minimal: "true" }} className={linkClass}>
        Privacy
      </Link>
      <Link to="/research-api-terms" search={{ minimal: "true" }} className={linkClass}>
        Research API
      </Link>
      <Link to="/faq" search={{ minimal: "true" }} className={linkClass}>
        FAQ
      </Link>
    </nav>
  );
}
