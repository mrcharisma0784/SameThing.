import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, ArrowRight, CheckCircle2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { z } from "zod";
import { toast } from "sonner";
import { Brand } from "@/components/Brand";
import { LegalLinks } from "@/components/LegalLinks";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
  isValidApiContact,
  RESEARCH_API_AVAILABLE,
  RESEARCH_API_PAUSE_MESSAGE,
} from "@/lib/api/research-availability";
import { getSiteUrl } from "@/lib/site-url";

export const Route = createFileRoute("/research-api")({
  validateSearch: z.object({
    plan: z.string().optional().catch(undefined),
    from: z.string().optional().catch(undefined),
  }),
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
  const { user, profile } = useAuth();
  const { plan: wantedPlan, from } = Route.useSearch();
  const fromSettings = from === "settings";
  const submit = useServerFn(submitApiAccessRequest);
  const [name, setName] = useState("");
  const [organization, setOrganization] = useState("");
  const [contact, setContact] = useState("");
  const [website, setWebsite] = useState("");
  const [useCase, setUseCase] = useState("");
  const [plan, setPlan] = useState<ApiRatePlan>("hobby");
  useEffect(() => {
    // Preselect the plan chosen on the settings page.
    const match = API_PLAN_KEYS.find((key) => key === wantedPlan);
    if (match) setPlan(match);
  }, [wantedPlan]);
  const [scopes, setScopes] = useState<Set<ApiOpenScope>>(new Set(API_SCOPES_OPEN));
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [doneSignedIn, setDoneSignedIn] = useState(false);

  useEffect(() => {
    if (user?.email) setContact((current) => current || user.email || "");
  }, [user?.email]);

  const toggleScope = (scope: ApiOpenScope) =>
    setScopes((current) => {
      const next = new Set(current);
      if (next.has(scope)) next.delete(scope);
      else next.add(scope);
      return next;
    });

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!isValidApiContact(contact))
      return toast.error("Enter a valid email address or phone number.");
    if (scopes.size === 0) return toast.error("Choose at least one data scope.");
    if (!accepted) return toast.error("Please accept the Terms of Research API.");
    setBusy(true);
    try {
      const result = await submit({
        data: {
          applicant_name: name || profile?.username || "",
          contact: contact.trim(),
          website,
          organization,
          use_case: useCase,
          requested_scopes: Array.from(scopes),
          expected_volume: plan,
          accepted_terms: true,
        },
      });
      if (result.ok) {
        setDone(result.message);
        setDoneSignedIn(result.signed_in);
      } else toast.error(result.error);
    } catch {
      toast.error("We could not send your request. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-dvh flex-col bg-background text-foreground">
      <header className="border-b border-border/60">
        <div className="mx-auto flex max-w-xl items-center justify-between px-4 py-4">
          <Link to="/" aria-label="Back to SameThing home">
            <Brand size="sm" />
          </Link>
          {fromSettings ? (
            <Link
              to="/settings"
              className="inline-flex items-center gap-2 rounded-full border border-border bg-background/60 px-3 py-2 text-xs uppercase tracking-widest text-foreground transition-colors hover:border-accent/50 hover:text-accent"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Settings
            </Link>
          ) : (
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card/70 px-3 py-2 text-xs text-muted-foreground transition-colors hover:border-accent/50 hover:text-foreground"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Landing Page
            </Link>
          )}
        </div>
      </header>

      <div className="mx-auto w-full max-w-xl flex-1 px-4 py-10">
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
        ) : done ? (
          <section className="mt-8 rounded-2xl border border-accent/30 bg-card/60 p-5">
            <CheckCircle2 className="h-5 w-5 text-accent" />
            <p className="mt-3 text-sm leading-6 text-foreground">{done}</p>
            {doneSignedIn ? (
              <>
                <p className="mt-2 text-xs leading-5 text-muted-foreground">
                  Follow the status of your request, and find your key once it is approved, in the
                  API Dashboard.
                </p>
                <Link
                  to="/api-dashboard"
                  className="pressable mt-4 inline-flex items-center gap-2 rounded-full bg-accent px-4 py-2.5 text-xs font-medium text-accent-foreground"
                >
                  Open API Dashboard <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </>
            ) : (
              <p className="mt-2 text-xs leading-5 text-muted-foreground">
                We will reach you at the contact you gave. Once approved, sign in to SameThing. with
                the same email to find your key in the API Dashboard.
              </p>
            )}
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
              Contact <span className="text-muted-foreground/60">(email or phone number)</span>
              <input
                required
                type="text"
                inputMode="email"
                autoComplete="email"
                maxLength={160}
                value={contact}
                onChange={(event) => setContact(event.target.value)}
                placeholder="name@example.com or +90 5xx xxx xx xx"
                className={field}
              />
              <span className="mt-1.5 block text-[11px] leading-4 text-muted-foreground/70">
                Used only to reply about your application. No account is needed.
              </span>
            </label>

            <input
              type="text"
              name="website"
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              value={website}
              onChange={(event) => setWebsite(event.target.value)}
              className="absolute -left-[9999px] h-0 w-0 opacity-0"
            />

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

            <div className="block text-xs text-muted-foreground">
              <span id="plan-label">Plan</span>
              <Select value={plan} onValueChange={(value) => setPlan(value as ApiRatePlan)}>
                <SelectTrigger
                  aria-labelledby="plan-label"
                  className="mt-1.5 h-auto rounded-xl border-border bg-background px-3 py-2.5 text-sm text-foreground shadow-none transition-colors hover:border-accent/50 focus:border-accent/60 focus:ring-0 data-[state=open]:border-accent/60"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent
                  position="popper"
                  side="top"
                  avoidCollisions={false}
                  sideOffset={6}
                  className="w-(--radix-select-trigger-width) rounded-2xl border-border bg-card p-1 text-foreground shadow-[0_20px_60px_rgba(0,0,0,0.4)]"
                >
                  {API_PLAN_KEYS.map((key) => {
                    const item = API_RATE_PLANS[key];
                    return (
                      <SelectItem
                        key={key}
                        value={key}
                        className="cursor-pointer rounded-xl py-2.5 pl-3 pr-9 text-sm focus:bg-accent/15 focus:text-foreground data-[state=checked]:text-accent"
                      >
                        {item.label}
                        {item.requestsPerMinute
                          ? ` · ${item.requestsPerMinute}/min · ${item.requestsPerDay}/day`
                          : " · agreed with you"}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>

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
                  search={{ minimal: "true" }}
                  target="_blank"
                  className="text-foreground underline underline-offset-2"
                >
                  Terms of Research API
                </Link>
                , the{" "}
                <Link
                  to="/terms"
                  search={{ minimal: "true" }}
                  target="_blank"
                  className="text-foreground underline underline-offset-2"
                >
                  Terms of Service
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
              className="pressable inline-flex w-full items-center justify-center gap-2 rounded-full bg-accent px-4 py-3 text-xs font-medium text-accent-foreground disabled:opacity-50"
            >
              {busy ? "Sending…" : "Send request"}
              {!busy && <ArrowRight className="h-3.5 w-3.5" />}
            </button>
          </form>
        )}
      </div>

      <footer className="border-t border-border/60 px-4 py-6">
        <LegalLinks />
      </footer>
    </main>
  );
}
