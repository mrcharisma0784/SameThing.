import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Camera, ImagePlus, RotateCcw, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { submitParentalId } from "@/lib/api/parental.functions";
import { compressIdPhoto, IdPhotoQualityError } from "@/lib/id-photo";

/** Under-15 step: send a photo of a parent or guardian's ID card (camera or gallery) for review. */
export function ParentIdStep({
  gender,
  rejectReason,
  onSent,
}: {
  gender: string;
  rejectReason?: string | null;
  onSent: () => void | Promise<unknown>;
}) {
  const send = useServerFn(submitParentalId);
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [declared, setDeclared] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const pick = async (file?: File) => {
    if (!file) return;
    setError("");
    try {
      setPhoto(await compressIdPhoto(file));
    } catch (err) {
      setPhoto(null);
      setError(
        err instanceof IdPhotoQualityError
          ? err.message
          : "That photo could not be read. Please take it again or choose another one.",
      );
    }
  };

  const submit = async () => {
    if (!photo || !declared) return;
    setBusy(true);
    setError("");
    try {
      const res = await send({ data: { gender, image: photo.split(",")[1], declared: true } });
      if (res.error) {
        setError(res.error);
        return;
      }
      setPhoto(null);
      setDeclared(false);
      toast.success("Sent for review.");
      await onSent();
    } catch {
      setError("Upload failed. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  const fileInput = (ref: typeof camera, capture: boolean) => (
    <input
      ref={ref}
      type="file"
      accept="image/*"
      {...(capture ? { capture: "environment" as const } : {})}
      className="sr-only"
      onChange={(e) => {
        void pick(e.target.files?.[0]);
        e.currentTarget.value = "";
      }}
    />
  );

  return (
    <>
      <p className="text-sm text-muted-foreground">
        {rejectReason
          ? `The last photo was not accepted: ${rejectReason}`
          : "Because you are under 15, a parent or guardian must approve your account. Send a photo of the front of their ID card. They may cover the ID and serial numbers."}
      </p>
      {fileInput(camera, true)}
      {fileInput(gallery, false)}
      {/* Framed in the proportions of an ID card. */}
      <div className="grid aspect-[85.6/54] w-full place-items-center overflow-hidden rounded-2xl border border-dashed border-accent/60 bg-background">
        {photo ? (
          <img src={photo} alt="ID card preview" className="h-full w-full object-contain" />
        ) : (
          <span className="px-4 text-center text-xs text-muted-foreground">
            Lay the card flat, sideways, in good light. The whole card should fill this frame and
            the text must be sharp.
          </span>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => camera.current?.click()}
          className="rounded-full"
        >
          {photo ? <RotateCcw className="mr-2 h-4 w-4" /> : <Camera className="mr-2 h-4 w-4" />}
          {photo ? "Retake" : "Camera"}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => gallery.current?.click()}
          className="rounded-full"
        >
          <ImagePlus className="mr-2 h-4 w-4" /> Gallery
        </Button>
      </div>
      <label className="flex items-start gap-3 text-left text-sm text-foreground">
        <input
          type="checkbox"
          checked={declared}
          onChange={(e) => setDeclared(e.target.checked)}
          className="mt-1 accent-[var(--accent)]"
        />
        This is the ID card of my parent or guardian. They are 18 or older, know about this request
        and agree to the photo being checked.
      </label>
      <p className="flex items-start gap-2 text-left text-xs text-muted-foreground">
        <ShieldCheck className="h-4 w-4 shrink-0 text-accent" />
        Stored privately, seen only by an authorised reviewer and deleted after a decision.
      </p>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button
        onClick={submit}
        disabled={busy || !photo || !declared}
        className="w-full rounded-full bg-accent text-accent-foreground hover:bg-accent/90"
      >
        {busy ? "Sending…" : "Send for review"}
      </Button>
    </>
  );
}
