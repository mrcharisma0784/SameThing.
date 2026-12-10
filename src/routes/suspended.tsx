import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Brand } from "@/components/Brand";
import { useAuth } from "@/hooks/use-auth";
import { getMySuspension, submitSuspensionAppeal } from "@/lib/api/appeals.functions";
import { cn } from "@/lib/utils";
import { Check, Clock, X } from "lucide-react";

export const Route = createFileRoute("/suspended")({
  ssr: false,
  head: () => ({
    meta: [{ title: "Account suspended · SameThing." }, { name: "robots", content: "noindex" }],
  }),
  component: SuspendedPage,
});

const MIN_LENGTH = 20;
const MAX_LENGTH = 1500;

function formatDate(value: string | null | undefined) {
  if (!value || Number.isNaN(new Date(value).getTime())) return "";
  return new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function SuspendedPage() {
  const { user, loading, signOut } = useAuth();
  const qc = useQueryClient();
  const statusFn = useServerFn(getMySuspension);
  const submitFn = useServerFn(submitSuspensionAppeal);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["my-suspension"],
    queryFn: () => statusFn(),
    enabled: !!user,
    // The decision can arrive while this page is open.
    refetchInterval: 30_000,
    refetchOnWindowFocus: true,
  });

  const leave = async () => {
    await signOut();
    window.location.assign("/auth");
  };

  const send = async () => {
    setBusy(true);
    try {
      const result = await submitFn({ data: { message } });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      setMessage("");
      toast.success("Appeal sent. We'll review it.");
      await qc.invalidateQueries({ queryKey: ["my-suspension"] });
    } catch {
      toast.error("Could not send your appeal. Try again in a moment.");
    } finally {
      setBusy(false);
    }
  };

  let body: React.ReactNode;
  if (loading || (user && isLoading)) {
    body = <p className="text-sm text-muted-foreground">Loading…</p>;
  } else if (!user) {
    body = (
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Sign in to see your suspension and the status of your appeal.
        </p>
        <Link
          to="/auth"
          className="inline-flex rounded-full bg-accent px-5 py-2 text-sm font-medium text-accent-foreground"
        >
          Sign in
        </Link>
      </div>
    );
  } else if (isError || !data) {
    body = (
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">Couldn't load your status.</p>
        <button
          type="button"
          onClick={() => void refetch()}
          className="rounded-full border border-border px-4 py-2 text-sm hover:border-accent"
        >
          Try again
        </button>
      </div>
    );
  } else if (data.banned) {
    body = (
      <p className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
        This account has been banned from SameThing.
      </p>
    );
  } else if (!data.suspended) {
    const last = data.lastAppeal;
    body = (
      <div className="space-y-4">
        <p className="rounded-2xl border border-border bg-card px-4 py-3 text-sm text-foreground">
          Your account is active again.
          {last?.status === "approved" ? " Your appeal was accepted." : ""}
        </p>
        {last && <AppealStatus appeal={last} />}
        <Link
          to="/"
          className="inline-flex rounded-full bg-accent px-5 py-2 text-sm font-medium text-accent-foreground"
        >
          Back to SameThing.
        </Link>
      </div>
    );
  } else {
    const appeal = data.appeal;
    body = (
      <div className="space-y-5">
        <div className="rounded-2xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm leading-relaxed text-destructive">
          <p className="font-medium">Your account is suspended until {formatDate(data.until)}.</p>
          {data.reason && <p className="mt-1 text-destructive/90">Reason: {data.reason}</p>}
        </div>

        {appeal ? (
          <AppealStatus appeal={appeal} />
        ) : (
          <div className="rounded-2xl border border-border bg-card p-4">
            <h2 className="font-serif text-xl text-foreground">Think this is a mistake?</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Tell us what happened. A moderator will read it. You can appeal each suspension once.
            </p>
            <textarea
              value={message}
              onChange={(event) => setMessage(event.target.value.slice(0, MAX_LENGTH))}
              rows={5}
              placeholder="Explain why this decision should be reconsidered…"
              className="mt-3 w-full rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground"
            />
            <div className="mt-2 flex items-center justify-between gap-3">
              <span className="text-xs text-muted-foreground">
                {message.trim().length < MIN_LENGTH
                  ? `At least ${MIN_LENGTH} characters`
                  : `${message.length}/${MAX_LENGTH}`}
              </span>
              <button
                type="button"
                disabled={busy || message.trim().length < MIN_LENGTH}
                onClick={() => void send()}
                className="rounded-full bg-accent px-5 py-2 text-sm font-medium text-accent-foreground disabled:opacity-50"
              >
                {busy ? "Sending…" : "Send appeal"}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-background px-5 py-10 text-foreground">
      <div className="mx-auto max-w-md">
        <Brand size="lg" />
        <h1 className="brand-mark mt-8 text-4xl text-foreground">
          Suspended<span className="dot">.</span>
        </h1>
        <div className="mt-6">{body}</div>
        {user && (
          <button
            type="button"
            onClick={() => void leave()}
            className="mt-8 text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
          >
            Sign out
          </button>
        )}
      </div>
    </div>
  );
}

type Appeal = {
  message: string;
  status: "pending" | "approved" | "denied";
  admin_response: string | null;
  created_at: string;
  reviewed_at: string | null;
};

function AppealStatus({ appeal }: { appeal: Appeal }) {
  const decided = appeal.status !== "pending";
  const steps = [
    { label: "Appeal sent", detail: formatDate(appeal.created_at), done: true },
    {
      label: decided ? "Reviewed by a moderator" : "Waiting for a moderator",
      detail: decided ? formatDate(appeal.reviewed_at) : "We'll update this page.",
      done: decided,
    },
    {
      label:
        appeal.status === "approved"
          ? "Accepted. Suspension lifted"
          : appeal.status === "denied"
            ? "Not accepted. Suspension stays"
            : "Decision",
      detail: "",
      done: decided,
      tone: appeal.status,
    },
  ] as const;

  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <h2 className="font-serif text-xl text-foreground">Your appeal</h2>
      <ol className="mt-4 space-y-4">
        {steps.map((step, index) => {
          const tone = "tone" in step ? step.tone : undefined;
          return (
            <li key={index} className="flex gap-3">
              <span
                className={cn(
                  "mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full border",
                  !step.done && "border-border text-muted-foreground",
                  step.done && tone === "denied" && "border-destructive/50 text-destructive",
                  step.done &&
                    tone !== "denied" &&
                    "border-accent bg-accent text-accent-foreground",
                )}
              >
                {!step.done ? (
                  <Clock className="h-3 w-3" />
                ) : tone === "denied" ? (
                  <X className="h-3 w-3" />
                ) : (
                  <Check className="h-3 w-3" />
                )}
              </span>
              <div className="min-w-0">
                <p
                  className={cn("text-sm", step.done ? "text-foreground" : "text-muted-foreground")}
                >
                  {step.label}
                </p>
                {step.detail && <p className="text-xs text-muted-foreground">{step.detail}</p>}
              </div>
            </li>
          );
        })}
      </ol>
      {appeal.admin_response && (
        <div className="mt-4 rounded-xl border border-border bg-background/60 p-3 text-sm text-foreground">
          <p className="text-xs uppercase tracking-widest text-muted-foreground">
            Moderator's reply
          </p>
          <p className="mt-1 whitespace-pre-wrap">{appeal.admin_response}</p>
        </div>
      )}
      <details className="mt-4 text-sm">
        <summary className="cursor-pointer text-muted-foreground">What you wrote</summary>
        <p className="mt-2 whitespace-pre-wrap text-foreground">{appeal.message}</p>
      </details>
    </div>
  );
}
