import { useState, useSyncExternalStore, type MouseEvent } from "react";
import { useDevicePref } from "@/lib/device-prefs";
import { cn } from "@/lib/utils";

// Data saver: photos already tapped stay loaded until the page is reloaded.
const revealed = new Set<string>();

// The server snapshot counts as mobile, so a phone never starts a download before the check.
const subscribe = (notify: () => void) => {
  const query = window.matchMedia("(max-width: 767px)");
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
};
const isPhone = () => window.matchMedia("(max-width: 767px)").matches;

/** Shared avatar mark: uploaded photo when present, otherwise the neutral SameThing star. */
export function ProfileGlyph({
  value,
  photoUrl,
  photoClassName,
  className,
}: {
  value?: string | null;
  photoUrl?: string | null;
  photoClassName?: string;
  className?: string;
  strokeWidth?: number;
}) {
  const isMobile = useSyncExternalStore(subscribe, isPhone, () => true);
  // Counts as on until the browser is read, so nothing downloads before the check.
  const dataSaver = useDevicePref("data-saver", true);
  const [, setTick] = useState(0);
  if (photoUrl && dataSaver && isMobile && !revealed.has(photoUrl)) {
    const reveal = (event: MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
      revealed.add(photoUrl);
      setTick((n) => n + 1);
    };
    return (
      <span
        role="button"
        aria-label="Load photo"
        onClick={reveal}
        className={cn(
          "inline-flex shrink-0 items-center justify-center rounded-full bg-muted leading-none",
          photoClassName ?? className,
        )}
      >
        {value || "✹"}
      </span>
    );
  }
  if (photoUrl) {
    return (
      <img
        src={photoUrl}
        alt=""
        loading="lazy"
        decoding="async"
        className={cn("shrink-0 rounded-full bg-muted object-cover", photoClassName ?? className)}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={cn("inline-flex shrink-0 items-center justify-center leading-none", className)}
    >
      {value || "✹"}
    </span>
  );
}
