import { useState } from "react";
import { CalendarDays, Clock } from "lucide-react";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/** value / onChange use the "YYYY-MM-DDTHH:mm" local format (same as datetime-local). */
function parse(value: string): Date | undefined {
  const d = new Date(value);
  return value && !Number.isNaN(d.getTime()) ? d : undefined;
}
const pad = (n: number) => String(n).padStart(2, "0");
function format(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5);

export function SchedulePicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const date = parse(value);
  const now = new Date();

  const update = (base: Date, h: number, m: number) => {
    const next = new Date(base);
    next.setHours(h, m, 0, 0);
    onChange(format(next));
  };
  const hour = date?.getHours() ?? 9;
  const minute = date ? (Math.round(date.getMinutes() / 5) * 5) % 60 : 0;

  const chip = (active: boolean) =>
    cn(
      "rounded-lg px-2 py-1.5 text-center text-sm tabular-nums transition-colors",
      active ? "bg-accent text-accent-foreground" : "text-foreground hover:bg-secondary/60",
    );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label="Publish date and time"
          className="flex w-full items-center gap-2 rounded-xl border border-border bg-background px-3 py-2.5 text-left text-sm outline-none focus:border-accent"
        >
          <CalendarDays className="h-4 w-4 text-muted-foreground" />
          <span className={cn("flex-1", !date && "text-muted-foreground")}>
            {date
              ? date.toLocaleString(undefined, {
                  weekday: "short",
                  day: "numeric",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : "Pick date & time"}
          </span>
          <Clock className="h-4 w-4 text-muted-foreground" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[min(20rem,calc(100vw-2rem))] p-2">
        <Calendar
          mode="single"
          selected={date}
          defaultMonth={date}
          disabled={{ before: new Date(now.getFullYear(), now.getMonth(), now.getDate()) }}
          onSelect={(day) => day && update(day, hour, minute)}
        />
        <div className="mt-1 grid grid-cols-2 gap-2 border-t border-border px-1 pt-2">
          <div>
            <p className="mb-1 text-[10px] uppercase tracking-widest text-muted-foreground">Hour</p>
            <div className="grid max-h-32 grid-cols-4 gap-1 overflow-y-auto">
              {HOURS.map((h) => (
                <button
                  type="button"
                  key={h}
                  className={chip(h === hour)}
                  onClick={() => update(date ?? now, h, minute)}
                >
                  {pad(h)}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-1 text-[10px] uppercase tracking-widest text-muted-foreground">Min</p>
            <div className="grid max-h-32 grid-cols-3 gap-1 overflow-y-auto">
              {MINUTES.map((m) => (
                <button
                  type="button"
                  key={m}
                  className={chip(m === minute)}
                  onClick={() => update(date ?? now, hour, m)}
                >
                  {pad(m)}
                </button>
              ))}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="mt-2 w-full rounded-xl bg-accent px-3 py-2 text-sm font-medium text-accent-foreground"
        >
          Done
        </button>
      </PopoverContent>
    </Popover>
  );
}
