import { Fragment } from "react";
import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";

const LINKS = [
  { to: "/terms", label: "Terms" },
  { to: "/privacy", label: "Privacy" },
  { to: "/research-api-terms", label: "Research API" },
  { to: "/faq", label: "FAQ" },
] as const;

/** Shared "Terms · Privacy · Research API · FAQ" footer row. */
export function LegalLinks({
  className,
  minimal = true,
}: {
  className?: string;
  /** false keeps a signed-in person inside the app layout. */
  minimal?: boolean;
}) {
  return (
    <nav
      aria-label="Legal"
      className={cn(
        "flex w-full flex-wrap items-center justify-center gap-x-2 text-[11px] uppercase tracking-widest text-muted-foreground",
        className,
      )}
    >
      {LINKS.map((link, index) => (
        <Fragment key={link.to}>
          {index > 0 && <span aria-hidden="true">·</span>}
          <Link
            to={link.to}
            search={minimal ? { minimal: "true" } : {}}
            className="py-1 transition-colors hover:text-foreground"
          >
            {link.label}
          </Link>
        </Fragment>
      ))}
    </nav>
  );
}
