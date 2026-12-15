import { cn } from "@/lib/utils";

export function Brand({
  className,
  size = "md",
  showMark = true,
  wordmarkClassName,
  markClassName,
}: {
  className?: string;
  size?: "sm" | "md" | "lg" | "xl";
  showMark?: boolean;
  wordmarkClassName?: string;
  markClassName?: string;
}) {
  const sizes = {
    sm: "text-[1.12rem]",
    md: "text-[1.48rem]",
    lg: "text-[2rem]",
    xl: "text-[3rem]",
  } as const;
  return (
    <span className={cn("brand-mark inline-flex items-center gap-2", sizes[size], className)}>
      {showMark && (
        <span
          className={cn(
            "inline-grid shrink-0 place-items-center overflow-hidden border border-border/70 bg-[#f1f1ef]",
            "h-10 w-10 rounded-full p-0",
            markClassName,
          )}
        >
          <img
            src="/pp-logo.png"
            alt=""
            aria-hidden="true"
            className="h-full w-full object-contain"
          />
        </span>
      )}
      <span className={cn("inline-flex items-baseline", wordmarkClassName)}>
        <span>SameThing</span>
        <span className="dot">.</span>
      </span>
    </span>
  );
}
