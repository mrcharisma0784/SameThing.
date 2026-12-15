import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { Camera, Check, RotateCcw, ShieldCheck } from "lucide-react";
import { z } from "zod";
import { Brand } from "@/components/Brand";
import { Button } from "@/components/ui/button";
import { declineParentalConsent, submitParentId } from "@/lib/api/parental.functions";

export const Route = createFileRoute("/parent-consent")({
  validateSearch: z.object({ token: z.string().optional().catch(undefined) }),
  head: () => ({
    meta: [{ title: "Parent approval · SameThing." }, { name: "robots", content: "noindex" }],
  }),
  component: ParentConsentPage,
});

type Stage = "intro" | "photo" | "sent" | "denied" | "invalid";

/** Re-encodes to a smaller JPEG. This also drops location and other camera metadata. */
async function compress(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    if (Math.max(bitmap.width, bitmap.height) < 800) throw new Error("small");
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    bitmap.close();
  }
}

function ParentConsentPage() {
  const { token } = Route.useSearch();
  const decline = useServerFn(declineParentalConsent);
  const submit = useServerFn(submitParentId);
  const input = useRef<HTMLInputElement>(null);
  const [stage, setStage] = useState<Stage>("intro");
  const [photo, setPhoto] = useState<string | null>(null);
  const [declared, setDeclared] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => window.scrollTo(0, 0), [stage]);

  const pick = async (file?: File) => {
    if (!file) return;
    setError("");
    try {
      setPhoto(await compress(file));
    } catch {
      setError("That photo is too small or could not be read. Please take it again.");
    }
  };

  const send = async () => {
    if (!token || !photo || !declared) return;
    setBusy(true);
    setError("");
    try {
      const res = await submit({ data: { token, image: photo.split(",")[1], declared: true } });
      if (res.ok) {
        setPhoto(null);
        setStage("sent");
      } else if (res.reason === "link") setStage("invalid");
      else setError("The photo could not be saved. Please take it again.");
    } catch {
      setError("Upload failed. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  const refuse = async () => {
    if (!token) return;
    setBusy(true);
    setError("");
    try {
      const res = await decline({ data: { token } });
      setStage(res.ok ? "denied" : "invalid");
    } catch {
      setError("Could not send your answer. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const current = !token ? "invalid" : stage;
  const step = current === "intro" ? 0 : current === "photo" ? 1 : current === "sent" ? 2 : -1;
  const primary = "h-11 w-full rounded-full bg-accent text-accent-foreground hover:bg-accent/90";

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-sm space-y-5 rounded-3xl border border-border bg-card p-6">
        <div className="flex justify-center">
          <Brand size="md" markClassName="h-7 w-7" />
        </div>

        {step >= 0 && (
          <ol className="grid grid-cols-3 gap-2" aria-label="Progress">
            {["Request", "ID photo", "Review"].map((name, i) => (
              <li key={name} aria-current={i === step ? "step" : undefined}>
                <span
                  className={`block h-1 rounded-full ${i <= step ? "bg-accent" : "bg-border"}`}
                />
                <span
                  className={`mt-1.5 block text-center text-[11px] ${i === step ? "text-foreground" : "text-muted-foreground"}`}
                >
                  {name}
                </span>
              </li>
            ))}
          </ol>
        )}

        {current === "intro" && (
          <>
            <h1 className="text-center font-serif text-3xl italic text-foreground">
              Your approval is needed.
            </h1>
            <p className="text-sm leading-relaxed text-muted-foreground">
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
            <Button onClick={() => setStage("photo")} disabled={busy} className={primary}>
              Continue with my ID card
            </Button>
            <Button
              variant="outline"
              onClick={refuse}
              disabled={busy}
              className="h-11 w-full rounded-full"
            >
              Decline
            </Button>
          </>
        )}

        {current === "photo" && (
          <>
            <h1 className="text-center font-serif text-3xl italic text-foreground">
              Photograph your ID card.
            </h1>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Front side of <strong className="text-foreground">your own</strong> card. Your name,
              date of birth and photo must be readable. You may cover the ID and serial numbers.
            </p>
            <input
              ref={input}
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only"
              onChange={(e) => {
                void pick(e.target.files?.[0]);
                e.currentTarget.value = "";
              }}
            />
            {/* Framed in the proportions of an ID card. */}
            <button
              type="button"
              disabled={busy}
              onClick={() => input.current?.click()}
              className="relative grid aspect-[85.6/54] w-full place-items-center overflow-hidden rounded-2xl border border-dashed border-accent/60 bg-background"
            >
              {photo ? (
                <img src={photo} alt="Your ID card" className="h-full w-full object-contain" />
              ) : (
                <span className="flex flex-col items-center gap-2 text-sm text-foreground">
                  <Camera className="h-6 w-6 text-accent" />
                  Take photo
                </span>
              )}
            </button>
            {photo && (
              <Button
                variant="ghost"
                disabled={busy}
                onClick={() => input.current?.click()}
                className="w-full rounded-full"
              >
                <RotateCcw className="mr-2 h-4 w-4" /> Retake
              </Button>
            )}
            <label className="flex items-start gap-3 text-sm text-foreground">
              <input
                type="checkbox"
                checked={declared}
                onChange={(e) => setDeclared(e.target.checked)}
                className="mt-1 accent-[var(--accent)]"
              />
              I am this child’s parent or guardian, I am 18 or older, and I consent to my ID photo
              being checked for this approval.
            </label>
            <p className="flex items-start gap-2 text-xs text-muted-foreground">
              <ShieldCheck className="h-4 w-4 shrink-0 text-accent" />
              Stored privately and deleted as soon as it has been reviewed.
            </p>
            <Button onClick={send} disabled={busy || !photo || !declared} className={primary}>
              {busy ? "Sending…" : "Send for review"}
            </Button>
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => setStage("intro")}
              className="w-full rounded-full"
            >
              Back
            </Button>
          </>
        )}

        {current === "sent" && (
          <div className="space-y-3 text-center">
            <Check className="mx-auto h-10 w-10 text-accent" />
            <h1 className="font-serif text-3xl italic text-foreground">Sent for review.</h1>
            <p className="text-sm text-muted-foreground">
              The account opens once we approve it. If the photo is not clear enough, we will email
              you a new link. You can close this page.
            </p>
          </div>
        )}
        {current === "denied" && (
          <p className="text-center font-serif text-2xl italic text-foreground">
            Declined. No access was given.
          </p>
        )}
        {current === "invalid" && (
          <p className="text-center text-sm text-muted-foreground">
            This link is invalid, expired or already used. Ask for a new email.
          </p>
        )}
        {error && (
          <p role="alert" className="text-center text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
    </main>
  );
}
