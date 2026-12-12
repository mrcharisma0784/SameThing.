import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { z } from "zod";
import { Brand } from "@/components/Brand";
import { Button } from "@/components/ui/button";
import { respondParentalConsent } from "@/lib/api/parental.functions";

export const Route = createFileRoute("/parent-consent")({
  validateSearch: z.object({ token: z.string().optional().catch(undefined) }),
  head: () => ({
    meta: [{ title: "Parent approval · SameThing." }, { name: "robots", content: "noindex" }],
  }),
  component: ParentConsentPage,
});

function ParentConsentPage() {
  const { token } = Route.useSearch();
  const respond = useServerFn(respondParentalConsent);
  const [state, setState] = useState<"ask" | "saving" | "approved" | "denied" | "invalid">("ask");

  const answer = async (approve: boolean) => {
    if (!token) return setState("invalid");
    setState("saving");
    try {
      const res = await respond({ data: { token, approve } });
      setState(res.ok ? (approve ? "approved" : "denied") : "invalid");
    } catch {
      setState("invalid");
    }
  };

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-sm space-y-4 rounded-3xl border border-border bg-card p-6 text-center">
        <Brand size="lg" />
        {state === "approved" || state === "denied" ? (
          <p className="font-serif text-2xl italic text-foreground">
            {state === "approved" ? "Approved. Thank you." : "Declined. No access was given."}
          </p>
        ) : state === "invalid" || !token ? (
          <p className="text-sm text-muted-foreground">
            This link is invalid, expired or already used. Ask for a new email.
          </p>
        ) : (
          <>
            <h1 className="font-serif text-2xl italic text-foreground">Your approval is needed.</h1>
            <p className="text-sm text-muted-foreground">
              A person under 15 asked to join SameThing., where people share short thoughts, vote
              and comment. Approve only if you are their parent or guardian. Read the{" "}
              <a href="/terms" className="underline">
                Terms
              </a>{" "}
              and{" "}
              <a href="/privacy" className="underline">
                Privacy Policy
              </a>
              .
            </p>
            <Button
              onClick={() => answer(true)}
              disabled={state === "saving"}
              className="w-full rounded-full bg-accent text-accent-foreground hover:bg-accent/90"
            >
              I am the parent or guardian, approve
            </Button>
            <Button
              variant="outline"
              onClick={() => answer(false)}
              disabled={state === "saving"}
              className="w-full rounded-full"
            >
              Decline
            </Button>
          </>
        )}
      </div>
    </main>
  );
}
