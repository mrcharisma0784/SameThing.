import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

const STARS = [1, 2, 3, 4, 5] as const;

/** Five outlined stars spread edge to edge; tap or drag across them to choose, selected ones fill white. */
export function StarRating({
  value,
  onChange,
  className,
}: {
  value: number;
  onChange: (value: number) => void;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);

  const fromPointer = (event: PointerEvent<HTMLDivElement>) => {
    const box = ref.current?.getBoundingClientRect();
    if (!box || box.width === 0) return;
    const ratio = (event.clientX - box.left) / box.width;
    onChange(Math.min(5, Math.max(1, Math.ceil(ratio * 5))));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowRight" || event.key === "ArrowUp") {
      event.preventDefault();
      onChange(Math.min(5, value + 1));
    } else if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
      event.preventDefault();
      onChange(Math.max(1, value - 1));
    }
  };

  return (
    <div
      ref={ref}
      role="slider"
      tabIndex={0}
      aria-label="Rating"
      aria-valuemin={1}
      aria-valuemax={5}
      aria-valuenow={value || undefined}
      aria-valuetext={value ? `${value} of 5 stars` : "No rating"}
      onKeyDown={onKeyDown}
      onPointerDown={(event) => {
        setDragging(true);
        event.currentTarget.setPointerCapture(event.pointerId);
        fromPointer(event);
      }}
      onPointerMove={(event) => dragging && fromPointer(event)}
      onPointerUp={() => setDragging(false)}
      onPointerCancel={() => setDragging(false)}
      className={cn(
        "flex w-full cursor-pointer select-none items-center justify-between rounded-xl py-1 outline-none [touch-action:pan-y] focus-visible:ring-2 focus-visible:ring-accent/50",
        className,
      )}
    >
      {STARS.map((n) => (
        <Star
          key={n}
          aria-hidden="true"
          className={cn(
            "h-8 w-8 shrink-0 text-white transition-[fill] duration-100",
            n <= value ? "fill-white" : "fill-transparent",
          )}
          strokeWidth={1.5}
        />
      ))}
    </div>
  );
}

/** Read-only stars for lists such as Admin / Feedback. */
export function StarsDisplay({
  value,
  className,
}: {
  value: number | null | undefined;
  className?: string;
}) {
  if (!value) {
    return <span className="text-xs text-muted-foreground">No rating</span>;
  }
  return (
    <span
      role="img"
      aria-label={`${value} of 5 stars`}
      className={cn("inline-flex items-center gap-0.5", className)}
    >
      {STARS.map((n) => (
        <Star
          key={n}
          aria-hidden="true"
          className={cn("h-3.5 w-3.5 text-white", n <= value ? "fill-white" : "fill-transparent")}
          strokeWidth={1.5}
        />
      ))}
      <span className="ml-1 text-xs text-muted-foreground">{value}/5</span>
    </span>
  );
}
