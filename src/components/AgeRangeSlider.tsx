import * as SliderPrimitive from "@radix-ui/react-slider";
import { pulseHaptic } from "@/lib/haptics";

const THUMB =
  "block h-6 w-6 rounded-full border-2 border-accent bg-background shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";

/** Two-thumb age range. Under-18s get 13–17 and adults 18–99+, so the range cannot cross 18. */
export function AgeRangeSlider({
  adult,
  minAge,
  maxAge,
  onChange,
}: {
  adult: boolean;
  minAge: number | null;
  maxAge: number | null;
  onChange: (minAge: number | null, maxAge: number | null) => void;
}) {
  const floor = adult ? 18 : 13;
  const ceil = adult ? 99 : 17;
  const clamp = (age: number) => Math.min(ceil, Math.max(floor, age));
  const low = clamp(minAge ?? floor);
  const high = Math.max(low, clamp(maxAge ?? ceil));
  const top = adult && high === ceil ? "99+" : String(high);

  return (
    <div>
      <div className="flex items-center justify-between text-sm text-foreground">
        <span>Age range</span>
        <span className="tabular-nums text-accent">
          {low} – {top}
        </span>
      </div>
      <SliderPrimitive.Root
        className="relative mt-2 flex h-8 w-full touch-none select-none items-center"
        min={floor}
        max={ceil}
        step={1}
        value={[low, high]}
        onValueChange={([nextLow, nextHigh]) => {
          if (nextLow === low && nextHigh === high) return;
          pulseHaptic(6);
          // A thumb resting on an end means no limit on that side.
          onChange(nextLow === floor ? null : nextLow, nextHigh === ceil ? null : nextHigh);
        }}
      >
        <SliderPrimitive.Track className="relative h-1.5 grow rounded-full bg-muted">
          <SliderPrimitive.Range className="absolute h-full rounded-full bg-accent" />
        </SliderPrimitive.Track>
        <SliderPrimitive.Thumb aria-label="Minimum age" className={THUMB} />
        <SliderPrimitive.Thumb aria-label="Maximum age" className={THUMB} />
      </SliderPrimitive.Root>
    </div>
  );
}
