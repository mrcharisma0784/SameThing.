import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Clock, Trash2 } from "lucide-react";
import {
  cancelScheduledThing,
  getScheduledThings,
  type ScheduledItem,
} from "@/lib/api/schedule.functions";

export function ScheduledThings({
  editingId,
  onEdit,
  onRemoved,
}: {
  editingId: string | null;
  onEdit: (item: ScheduledItem) => void;
  onRemoved: (id: string) => void;
}) {
  const qc = useQueryClient();
  const fetchItems = useServerFn(getScheduledThings);
  const cancel = useServerFn(cancelScheduledThing);
  const { data } = useQuery({ queryKey: ["scheduled-things"], queryFn: () => fetchItems() });
  const items = data?.items ?? [];
  if (!items.length) return null;

  return (
    <section className="rounded-2xl border border-border bg-card p-4" aria-label="Scheduled">
      <p className="text-xs uppercase tracking-widest text-muted-foreground">Scheduled</p>
      <ul className="mt-2 divide-y divide-border">
        {items.map((item) => (
          <li key={item.id} className="flex items-center gap-3 py-2.5">
            <Clock className="h-4 w-4 shrink-0 text-muted-foreground" />
            <button
              type="button"
              onClick={() => onEdit(item)}
              aria-current={editingId === item.id}
              className="pressable min-w-0 flex-1 rounded-lg text-left"
            >
              <span className="thing-text line-clamp-2 block text-sm text-foreground">
                {item.raw_text}
              </span>
              <span
                className={`block text-xs ${item.failed_reason ? "text-destructive" : "text-muted-foreground"}`}
              >
                {item.failed_reason ??
                  new Date(item.publish_at).toLocaleString([], {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                {editingId === item.id ? " · editing" : " · tap to edit"}
              </span>
            </button>
            <button
              type="button"
              aria-label="Cancel scheduled Thing"
              onClick={async () => {
                const res = await cancel({ data: { id: item.id } });
                if (res.error) toast.error(res.error);
                else onRemoved(item.id);
                void qc.invalidateQueries({ queryKey: ["scheduled-things"] });
              }}
              className="rounded-full p-2 text-muted-foreground hover:text-destructive"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
