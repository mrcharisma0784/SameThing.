import {
  ALL_DATA_EXPORT_CATEGORIES,
  DATA_EXPORT_CATEGORIES,
  type DataExportCategory,
} from "@/lib/data-export-categories";

export function DataCategoryPicker({
  value,
  onChange,
  disabled,
}: {
  value: DataExportCategory[];
  onChange: (next: DataExportCategory[]) => void;
  disabled?: boolean;
}) {
  const allSelected = value.length === ALL_DATA_EXPORT_CATEGORIES.length;
  const toggle = (id: DataExportCategory) =>
    onChange(value.includes(id) ? value.filter((item) => item !== id) : [...value, id]);
  return (
    <fieldset disabled={disabled} className="space-y-2">
      <legend className="sr-only">Choose which data to include</legend>
      <label className="flex items-center gap-2 text-xs font-medium text-foreground">
        <input
          type="checkbox"
          checked={allSelected}
          onChange={() => onChange(allSelected ? [] : [...ALL_DATA_EXPORT_CATEGORIES])}
          className="h-4 w-4 accent-[color:var(--accent)]"
        />
        Select all
      </label>
      <div className="space-y-1.5 rounded-xl border border-border bg-background p-3">
        {DATA_EXPORT_CATEGORIES.map((item) => (
          <label key={item.id} className="flex items-start gap-2 text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={value.includes(item.id)}
              onChange={() => toggle(item.id)}
              className="mt-0.5 h-4 w-4 shrink-0 accent-[color:var(--accent)]"
            />
            <span>
              <span className="text-foreground">{item.label}</span>
              <span className="block">{item.hint}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
