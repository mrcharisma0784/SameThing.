import { useState } from "react";
import { CalendarDays } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const pad = (n: number) => String(n).padStart(2, "0");
const toDate = (value?: string) => (value ? new Date(`${value}T00:00:00`) : undefined);

/** Site-styled replacement for <input type="date">; same "YYYY-MM-DD" values. */
export function DatePicker({
  value,
  onChange,
  min,
  max,
  label,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  label: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const date = toDate(value);
  const from = toDate(min);
  const to = toDate(max);
  const pick = (day?: Date) => {
    onChange(day ? `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}` : "");
    setOpen(false);
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={label}
          className={cn(
            "flex w-full items-center gap-2 rounded-xl border border-border bg-background px-3 py-2 text-left text-sm text-foreground",
            className,
          )}
        >
          <CalendarDays className="h-4 w-4 text-muted-foreground" />
          <span className={cn(!date && "text-muted-foreground")}>
            {date ? date.toLocaleDateString(undefined, { dateStyle: "medium" }) : label}
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-auto rounded-3xl p-2" collisionPadding={16}>
        <Calendar
          mode="single"
          captionLayout="label"
          selected={date}
          defaultMonth={date ?? from}
          disabled={[...(from ? [{ before: from }] : []), ...(to ? [{ after: to }] : [])]}
          onSelect={pick}
        />
        {value && (
          <button
            type="button"
            onClick={() => pick()}
            className="w-full rounded-full py-2 text-xs text-muted-foreground"
          >
            Clear
          </button>
        )}
      </PopoverContent>
    </Popover>
  );
}
