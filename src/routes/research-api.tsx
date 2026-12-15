import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, ArrowRight, CheckCircle2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Brand } from "@/components/Brand";
import { useAuth } from "@/hooks/use-auth";
import { submitApiAccessRequest } from "@/lib/api/api-access.functions";
import {
  API_PLAN_KEYS,
  API_RATE_PLANS,
  API_SCOPE_DETAILS,
  API_SCOPES_OPEN,
  type ApiOpenScope,
  type ApiRatePlan,
} from "@/lib/api/api-catalog";
import {
  RESEARCH_API_AVAILABLE,
  RESEARCH_API_PAUSE_MESSAGE,
} from "@/lib/api/research-availability";
import { getSiteUrl } from "@/lib/site-url";

export const Route = createFileRoute("/research-api")({
  head: () => ({
    meta: [
      { title: "Research API · Apply · SameThing." },
      {
        name: "description",
        content:
          "Apply for free, read-only Research API access to SameThing. metadata and anonymous aggregates.",
      },
    ],
    links: [{ rel: "canonical", href: getSiteUrl("/research-api") }],
  }),
  component: ResearchApiPage,
});

const field =
  "mt-1.5 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-foreground outline-none focus:border-accent/60";

function ResearchApiPage() {
  const { user, profile, loading } = useAuth();
  const submit = useServerFn(submitApiAccessRequest);
  const [name, setName] = useState("");
  const [organization, setOrganization] = useState("");
  const [useCase, setUseCase] = useState("");
  const [plan, setPlan] = useState<ApiRatePlan>("hobby");
  const [scopes, setScopes] = useState<Set<ApiOpenScope>>(new Set(API_SCOPES_OPEN));
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  const toggleScope = (scope: ApiOpenScope) =>
    setScopes((current) => {
      const next = new Set(current);
      if (next.has(scope)) next.delete(scope);
      else next.add(scope);
      return next;
    });

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (scopes.size === 0) return toast.error("Choose at least one data scope.");
    if (!accepted) return toast.error("Please accept the Research API Terms of Use.");
    setBusy(true);
    try {
      const result = await submit({
        data: {
          applicant_name: name || profile?.username || "",
          organization,
          use_case: useCase,
          requested_scopes: Array.from(scopes),
          expected_volume: plan,
          accepted_terms: true,
        },
      });
      if (result.ok) setDone(result.message);
      else toast.error(result.error);
    } catch {
      toast.error("We could not send your request. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-dvh bg-background text-foreground">
      <header className="border-b border-border/60">
        <div className="mx-auto flex max-w-xl items-center justify-between px-4 py-4">
          <Link to="/" aria-label="Back to SameThing home">
            <Brand size="sm" />
          </Link>
          <Link
            to="/documentation"
            className="text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            Documentation
          </Link>
        </div>
      </header>

      <div className="mx-auto max-w-xl px-4 py-10">
        <p className="text-[11px] uppercase tracking-[0.25em] text-accent">Research API</p>
        <h1 className="mt-3 font-serif text-4xl leading-tight">Apply for access.</h1>
        <p className="mt-4 text-sm leading-6 text-muted-foreground">
          Read-only access to metadata and anonymous aggregates. The first period is free: there is
          nothing to buy. Things and Quotes data cannot be pulled for now.
        </p>

        {!RESEARCH_API_AVAILABLE ? (
          <p className="mt-8 rounded-2xl border border-border bg-card/60 p-5 text-sm text-muted-foreground">
            {RESEARCH_API_PAUSE_MESSAGE}
          </p>
        ) : loading ? (
          <div className="mt-8 h-40 animate-pulse rounded-2xl border border-border bg-card/40" />
        ) : !user ? (
          <section className="mt-8 rounded-2xl border border-border bg-card/60 p-5">
            <p className="text-sm leading-6 text-muted-foreground">
              Applications are tied to a SameThing. account. Sign in or create one to continue.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link
                to="/auth"
                search={{ mode: "signin", next: "/research-api" }}
                className="inline-flex items-center gap-2 rounded-full bg-accent px-4 py-2.5 text-xs font-medium text-accent-foreground"
              >
                Sign in <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                to="/auth"
                search={{ mode: "signup", next: "/research-api" }}
                className="rounded-full border border-border px-4 py-2.5 text-xs hover:border-accent/50"
              >
                Create account
              </Link>
            </div>
          </section>
        ) : done ? (
          <section className="mt-8 rounded-2xl border border-accent/30 bg-card/60 p-5">
            <CheckCircle2 className="h-5 w-5 text-accent" />
            <p className="mt-3 text-sm leading-6 text-foreground">{done}</p>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">
              Follow the status of your request, and find your key once it is approved, in the API
              Dashboard.
            </p>
            <Link
              to="/api-dashboard"
              className="mt-4 inline-flex items-center gap-2 rounded-full bg-accent px-4 py-2.5 text-xs font-medium text-accent-foreground"
            >
              Open API Dashboard <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </section>
        ) : (
          <form onSubmit={(event) => void onSubmit(event)} className="mt-8 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs text-muted-foreground">
                Name
                <input
                  required
                  minLength={2}
                  maxLength={120}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder={profile?.username ?? ""}
                  className={field}
                />
              </label>
              <label className="text-xs text-muted-foreground">
                Organization <span className="text-muted-foreground/60">(optional)</span>
                <input
                  maxLength={160}
                  value={organization}
                  onChange={(event) => setOrganization(event.target.value)}
                  className={field}
                />
              </label>
            </div>

            <label className="block text-xs text-muted-foreground">
              What will you study?
              <textarea
                required
                minLength={20}
                maxLength={3000}
                rows={5}
                value={useCase}
                onChange={(event) => setUseCase(event.target.value)}
                placeholder="Describe the research question or population-level pattern you want to look at."
                className={`${field} resize-none leading-6`}
              />
            </label>

            <fieldset>
              <legend className="text-xs text-muted-foreground">Data scope</legend>
              <div className="mt-2 grid gap-2">
                {API_SCOPES_OPEN.map((scope) => (
                  <label
                    key={scope}
                    className="flex cursor-pointer items-start gap-3 rounded-xl border border-border bg-card/40 p-3"
                  >
                    <input
                      type="checkbox"
                      checked={scopes.has(scope)}
                      onChange={() => toggleScope(scope)}
                      className="mt-1 accent-[var(--accent)]"
                    />
                    <span>
                      <span className="block text-sm text-foreground">
                        {API_SCOPE_DETAILS[scope].label}
                      </span>
                      <span className="block text-xs leading-5 text-muted-foreground">
                        {API_SCOPE_DETAILS[scope].detail}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <label className="block text-xs text-muted-foreground">
              Plan
              <select
                value={plan}
                onChange={(event) => setPlan(event.target.value as ApiRatePlan)}
                className={field}
              >
                {API_PLAN_KEYS.map((key) => {
                  const item = API_RATE_PLANS[key];
                  return (
                    <option key={key} value={key}>
                      {item.label}
                      {item.requestsPerMinute
                        ? ` · ${item.requestsPerMinute}/min · ${item.requestsPerDay}/day`
                        : " · agreed with you"}
                    </option>
                  );
                })}
              </select>
            </label>

            <label className="flex cursor-pointer items-start gap-3 text-xs leading-5 text-muted-foreground">
              <input
                type="checkbox"
                required
                checked={accepted}
                onChange={(event) => setAccepted(event.target.checked)}
                className="mt-0.5 accent-[var(--accent)]"
              />
              <span>
                I have read and accept the{" "}
                <Link
                  to="/research-api-terms"
                  target="_blank"
                  className="text-foreground underline underline-offset-2"
                >
                  Research API Terms of Use
                </Link>
                , the{" "}
                <Link
                  to="/terms"
                  search={{ minimal: "true" }}
                  target="_blank"
                  className="text-foreground underline underline-offset-2"
                >
                  Terms
                </Link>{" "}
                and the{" "}
                <Link
                  to="/privacy"
                  search={{ minimal: "true" }}
                  target="_blank"
                  className="text-foreground underline underline-offset-2"
                >
                  Privacy Policy
                </Link>
                .
              </span>
            </label>

            <button
              type="submit"
              disabled={busy}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-accent px-4 py-3 text-xs font-medium text-accent-foreground disabled:opacity-50"
            >
              {busy ? "Sending…" : "Send request"}
              {!busy && <ArrowRight className="h-3.5 w-3.5" />}
            </button>
          </form>
        )}

        <nav className="mt-10 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] uppercase tracking-widest text-muted-foreground">
          <Link to="/" className="inline-flex items-center gap-1.5 hover:text-foreground">
            <ArrowLeft className="h-3.5 w-3.5" /> Home
          </Link>
          <Link to="/research-api-terms" className="hover:text-foreground">
            API Terms
          </Link>
          <Link to="/terms" search={{ minimal: "true" }} className="hover:text-foreground">
            Terms
          </Link>
          <Link to="/privacy" search={{ minimal: "true" }} className="hover:text-foreground">
            Privacy
          </Link>
        </nav>
      </div>
    </main>
  );
}
