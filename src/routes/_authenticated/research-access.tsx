import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Gauge, Gift, KeyRound } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { LegalLinks } from "@/components/LegalLinks";
import { OnboardingGate } from "@/components/OnboardingGate";
import { SettingsBackLink } from "@/components/SettingsBackLink";
import { getMyApiDashboard } from "@/lib/api/api-access.functions";
import { API_PLAN_KEYS, API_RATE_PLANS } from "@/lib/api/api-catalog";
import { getSiteUrl } from "@/lib/site-url";

export const Route = createFileRoute("/_authenticated/research-access")({
  head: () => ({
    meta: [{ title: "Research API · SameThing." }],
    links: [{ rel: "canonical", href: getSiteUrl("/research-access") }],
  }),
  component: ResearchAccessPage,
});

type PlanKey = (typeof API_PLAN_KEYS)[number];

const card = "mt-5 rounded-2xl border border-border bg-card p-5";
const eyebrow = "text-xs uppercase tracking-widest text-muted-foreground";

function ResearchAccessPage() {
  const getDashboard = useServerFn(getMyApiDashboard);
  const { data, error, isLoading } = useQuery({
    queryKey: ["api-dashboard"],
    queryFn: () => getDashboard(),
  });
  const [selected, setSelected] = useState<PlanKey>("hobby");
  const key = data?.keys.find(
    (k) => !k.revoked_at && (!k.expires_at || new Date(k.expires_at) > new Date()),
  );
  const plan = key ? API_RATE_PLANS[key.rate_plan as PlanKey] : null;
  const status = data?.active_request?.status;
  const waiting = status === "pending" || status === "reviewing" || status === "waitlist";

  return (
    <OnboardingGate>
      <AppShell>
        <SettingsBackLink />
        <h1 className="brand-mark text-3xl text-foreground">
          Research API<span className="dot">.</span>
        </h1>
        <p className="mt-1 text-xs uppercase tracking-widest text-muted-foreground">
          access · plan · application
        </p>

        <section className={card}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className={eyebrow}>Current plan</p>
              <p className="brand-mark mt-1 text-2xl text-foreground">
                {isLoading ? "…" : (plan?.label ?? "No access")}
                <span className="dot">.</span>
              </p>
            </div>
            {key && (
              <span className="shrink-0 rounded-full bg-accent/10 px-2.5 py-1 text-[11px] uppercase tracking-widest text-foreground">
                active
              </span>
            )}
          </div>
          <p className="mt-4 text-sm text-muted-foreground">
            {error
              ? error.message
              : isLoading
                ? "Checking your access…"
                : key
                  ? "Research API access is open on this account."
                  : waiting
                    ? `Your application is ${status}.`
                    : status === "declined"
                      ? "Your last application was declined."
                      : "Research API access is not open on this account."}
          </p>
        </section>

        {plan && data && (
          <section className={card}>
            <p className={eyebrow}>Access</p>
            <div className="mt-3 flex items-center gap-3 rounded-xl border border-border bg-background/40 p-3">
              <Gauge className="h-5 w-5 text-accent" />
              <p className="text-sm text-foreground">
                {plan.requestsPerMinute}/min · {plan.requestsPerDay.toLocaleString()}/day
                <span className="block text-xs text-muted-foreground">
                  {data.api_credits.toLocaleString()} API Credits left
                </span>
              </p>
            </div>
            <Link
              to="/api-dashboard"
              className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-full bg-secondary py-2.5 text-sm text-foreground"
            >
              <KeyRound className="h-4 w-4" /> Open API Dashboard
            </Link>
          </section>
        )}

        <section className="mt-5 rounded-2xl border border-accent/20 bg-card p-5">
          <p className={eyebrow}>Access includes</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {[
              "Read-only metadata and anonymous aggregates.",
              "A scoped key shown only in your API Dashboard.",
              "A monthly API Credit allowance for your plan.",
              "Things and Quotes data cannot be pulled for now.",
            ].map((text) => (
              <div
                key={text}
                className="flex gap-2 rounded-xl border border-border/70 bg-background/40 px-3 py-2 text-xs leading-5 text-muted-foreground"
              >
                <Gift className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                <span>{text}</span>
              </div>
            ))}
          </div>
        </section>

        {!isLoading && !error && !key && !waiting && (
          <section className={card}>
            <p className={eyebrow}>Choose a plan</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {API_PLAN_KEYS.map((id) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={selected === id}
                  onClick={() => setSelected(id)}
                  className={`rounded-2xl border p-3 text-left transition-colors ${selected === id ? "border-accent bg-accent/10" : "border-border"}`}
                >
                  <p className="font-serif text-xl text-foreground">{API_RATE_PLANS[id].label}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {id === "enterprise"
                      ? "Agreed with you"
                      : `${API_RATE_PLANS[id].monthlyCredits.toLocaleString()} Credits / month`}
                  </p>
                </button>
              ))}
            </div>
            <a
              href={`/research-api?plan=${selected}`}
              className="mt-4 flex w-full items-center justify-center rounded-full bg-accent py-2.5 text-sm font-medium text-accent-foreground"
            >
              Apply for access
            </a>
            <p className="mt-2 text-center text-[12px] text-muted-foreground">
              The first period is free. Nothing is charged.
            </p>
          </section>
        )}
        <LegalLinks minimal={false} className="mt-6" />
      </AppShell>
    </OnboardingGate>
  );
}
