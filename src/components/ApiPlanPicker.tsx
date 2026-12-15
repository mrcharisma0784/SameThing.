import { API_PLAN_KEYS, API_RATE_PLANS, type ApiRatePlan } from "@/lib/api/api-catalog";

/** Plan cards shared by Settings / Research API and the apply form: limits and monthly tokens. */
export function ApiPlanPicker({
  value,
  onChange,
}: {
  value: ApiRatePlan;
  onChange: (plan: ApiRatePlan) => void;
}) {
  return (
    <div role="group" aria-label="Plan" className="grid grid-cols-2 gap-2">
      {API_PLAN_KEYS.map((id) => {
        const item = API_RATE_PLANS[id];
        return (
          <button
            key={id}
            type="button"
            aria-pressed={value === id}
            onClick={() => onChange(id)}
            className={`rounded-2xl border p-3 text-left transition-colors ${value === id ? "border-accent bg-accent/10" : "border-border"}`}
          >
            <p className="font-serif text-xl text-foreground">{item.label}</p>
            {item.monthlyCredits ? (
              <div className="mt-0.5 space-y-0.5 text-[11px] leading-4 text-muted-foreground">
                <p>{item.requestsPerMinute} RPM</p>
                <p>{item.requestsPerDay.toLocaleString()} RPD</p>
                <p>{item.monthlyCredits.toLocaleString()} Tokens / month</p>
              </div>
            ) : (
              <p className="mt-0.5 text-[11px] leading-4 text-muted-foreground">Agreed with you</p>
            )}
          </button>
        );
      })}
    </div>
  );
}
