import { useRef, useState } from "react";
import { ImagePlus } from "lucide-react";
import { Button } from "@/components/ui/button";

export type PreparedProfilePhoto = { image: string; mime: "image/webp" | "image/gif" };

export function ProfilePhotoPicker({
  premium,
  busy,
  uploadError,
  onPrepared,
}: {
  premium: boolean;
  busy?: boolean;
  uploadError?: boolean;
  onPrepared: (photo: PreparedProfilePhoto) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const [preparing, setPreparing] = useState(false);

  const choose = async (file?: File) => {
    setError("");
    if (!file) return;
    setPreparing(true);
    try {
      onPrepared(await prepareProfilePhoto(file, premium));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not prepare this photo.");
    } finally {
      setPreparing(false);
    }
  };

  const disabled = Boolean(busy || preparing);
  return (
    <div className="space-y-2">
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif,image/gif"
        className="sr-only"
        onChange={(e) => {
          void choose(e.target.files?.[0]);
          e.currentTarget.value = "";
        }}
      />
      <Button
        type="button"
        variant="outline"
        disabled={disabled}
        onClick={() => input.current?.click()}
        className="h-auto w-full justify-start gap-3 rounded-xl border-dashed bg-background p-3 text-left hover:border-accent/50 hover:bg-secondary/30"
      >
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-accent/10 text-accent">
          <ImagePlus className="h-5 w-5" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium text-foreground">
            {preparing ? "Preparing photo…" : busy ? "Saving photo…" : "Choose from gallery"}
          </span>
          <span className="mt-0.5 block text-[12px] font-normal text-muted-foreground">
            Select an existing image from your device
          </span>
        </span>
      </Button>
      {error || uploadError ? (
        <p role="alert" className="text-xs text-destructive">
          {error || "Could not save this photo. Please try another one."}
        </p>
      ) : null}
    </div>
  );
}

/** Validates and converts a picked image. Throws an Error with a user-facing message. */
export async function prepareProfilePhoto(
  file: File,
  premium: boolean,
): Promise<PreparedProfilePhoto> {
  if (file.type === "image/gif") {
    if (!premium) throw new Error("Animated GIF profile photos require Premium.");
    if (file.size > 2 * 1024 * 1024) throw new Error("GIFs must be 2 MiB or smaller.");
    return { image: await asDataUrl(file), mime: "image/gif" };
  }
  if (!["image/jpeg", "image/png", "image/webp", "image/avif"].includes(file.type)) {
    throw new Error("Choose a JPEG, PNG, WebP, AVIF or GIF image.");
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error("Photos must be 5 MiB or smaller before conversion.");
  }

  const bitmap = await createImageBitmap(file);
  try {
    const side = Math.min(bitmap.width, bitmap.height);
    const sx = (bitmap.width - side) / 2;
    const sy = (bitmap.height - side) / 2;
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Image conversion isn't available.");
    ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, 512, 512);
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (result) => (result ? resolve(result) : reject(new Error("Could not convert this photo."))),
        "image/webp",
        0.84,
      ),
    );
    if (blob.size > 5 * 1024 * 1024) {
      throw new Error("Converted photo exceeds the 5 MiB limit.");
    }
    return { image: await asDataUrl(blob), mime: "image/webp" };
  } finally {
    bitmap.close();
  }
}

async function asDataUrl(blob: Blob) {
  return await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
    r.onerror = () => reject(new Error("Could not read this photo."));
    r.readAsDataURL(blob);
  });
}
