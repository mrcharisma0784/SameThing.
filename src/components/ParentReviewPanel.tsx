import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  adminDecideParentReview,
  adminGetParentId,
  adminListParentReviews,
} from "@/lib/api/parental-admin.functions";

type Review = Awaited<ReturnType<typeof adminListParentReviews>>[number];

export function ParentReviewPanel() {
  const list = useServerFn(adminListParentReviews);
  const reviews = useQuery({ queryKey: ["admin-parent-reviews"], queryFn: () => list() });

  if (reviews.isPending) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (reviews.isError)
    return <p className="text-sm text-destructive">Could not load parent reviews.</p>;
  return (
    <section className="space-y-3">
      <h2 className="font-serif text-2xl italic">Parent ID reviews ({reviews.data.length})</h2>
      {reviews.data.length === 0 && (
        <p className="text-sm text-muted-foreground">Nothing is waiting.</p>
      )}
      {reviews.data.map((r: Review) => (
        <ReviewCard key={r.user_id} review={r} onDone={() => void reviews.refetch()} />
      ))}
    </section>
  );
}

function ReviewCard({ review, onDone }: { review: Review; onDone: () => void }) {
  const getImage = useServerFn(adminGetParentId);
  const decide = useServerFn(adminDecideParentReview);
  const [image, setImage] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    try {
      await work();
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const show = () =>
    run(async () => {
      const res = await getImage({ data: { user_id: review.user_id } });
      if (res.image) setImage(res.image);
      else toast.error("The photo could not be opened. Reject to ask for a new one.");
    });

  const finish = (approve: boolean) =>
    run(async () => {
      const res = await decide({ data: { user_id: review.user_id, approve, reason } });
      if (res.error) {
        toast.error(res.error);
        return;
      }
      if (res.warning) toast.warning(res.warning);
      else
        toast.success(
          approve ? "Approved. Photo deleted." : "Rejected. The child can send a new photo.",
        );
      setImage(null);
      onDone();
    });

  return (
    <article className="space-y-3 rounded-2xl border border-border bg-card p-4">
      <div className="text-sm">
        <p className="font-medium">@{review.username ?? "unknown"}</p>
        <p className="text-muted-foreground">
          Child born {review.birth_date ?? "?"}
          {review.parent_email ? ` · Parent ${review.parent_email}` : ""}
        </p>
        <p className="text-xs text-muted-foreground">
          Sent {new Date(review.submitted_at).toLocaleString()}
        </p>
      </div>
      {image ? (
        <img
          src={image}
          alt="Parent ID card"
          className="max-h-96 w-full rounded-xl bg-background object-contain"
        />
      ) : (
        <Button variant="outline" className="rounded-full" disabled={busy} onClick={show}>
          Show ID photo
        </Button>
      )}
      <p className="text-xs text-muted-foreground">
        Check: a real ID card, readable, not expired, and the holder is 18 or older.
      </p>
      <Input
        value={reason}
        maxLength={200}
        onChange={(e) => setReason(e.target.value)}
        placeholder="Reason, required to reject (shown to the child)"
        aria-label="Rejection reason"
      />
      <div className="flex gap-2">
        {/* Approval needs the photo to have been looked at. */}
        <Button
          className="flex-1 rounded-full"
          disabled={busy || !image}
          onClick={() => finish(true)}
        >
          Approve
        </Button>
        <Button
          variant="outline"
          className="flex-1 rounded-full"
          disabled={busy || !reason.trim()}
          onClick={() => finish(false)}
        >
          Reject
        </Button>
      </div>
    </article>
  );
}
