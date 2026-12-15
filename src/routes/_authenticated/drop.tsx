import { confirmDialog } from "@/components/ui/confirm";
import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import {
  VisibilityPicker,
  type ThingVisibility,
  CommentAudiencePicker,
  type CommentAudience,
} from "@/components/VisibilityPicker";
import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { MentionTextarea } from "@/components/MentionTextarea";
import { ScheduledThings } from "@/components/ScheduledThings";
import { SchedulePicker } from "@/components/SchedulePicker";
import { scheduleThing, type ScheduledItem } from "@/lib/api/schedule.functions";
import { dropThing } from "@/lib/api/things.functions";
import { addCustomTag, getMyProfile } from "@/lib/api/me.functions";
import { suggestTags } from "@/lib/api/ai.functions";
import { scanContent } from "@/lib/api/moderation.functions";
import { TAGS } from "@/lib/thing-helpers";
import { cn } from "@/lib/utils";
import { effectivePlan } from "@/lib/premium";
import { pulseHaptic } from "@/lib/haptics";
import {
  DefinitiveError,
  isUnknownOutcome,
  newRequestId,
  pendingRequestStore,
  withTimeout,
  type PendingRequest,
} from "@/lib/safe-retry";
import { toast } from "sonner";
import { OnboardingGate } from "@/components/OnboardingGate";
import {
  ArrowRight,
  FileText,
  Heart,
  MessageCircle,
  Plus,
  Save,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { serverErrorMessage } from "@/lib/user-errors";

const EMPTY_TAGS: string[] = [];

// Drafts live only in this browser's localStorage (never uploaded) and expire after 30 days.
const DRAFT_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_DRAFTS = 20;
const draftsKey = (userId: string) => `samething:drop-drafts:v2:${userId}`;
// The single auto-saved draft of the previous version; moved into the list once.
const legacyDraftKey = (userId: string) => `samething:drop-draft:v1:${userId}`;
// Request id of a post attempt whose result we never saw (connection dropped).
const pendingKey = (userId: string) => `samething:drop-pending:v1:${userId}`;

type DropDraft = {
  id: string;
  raw: string;
  tags: string[];
  anonymous: boolean;
  commentsClosed: boolean;
  thingType?: "confession" | "question" | null;
  savedAt: number;
};

function normalizeDraft(value: unknown): DropDraft | null {
  if (!value || typeof value !== "object") return null;
  const parsed = value as Partial<DropDraft>;
  if (
    typeof parsed.raw !== "string" ||
    !parsed.raw.trim() ||
    typeof parsed.savedAt !== "number" ||
    Date.now() - parsed.savedAt > DRAFT_TTL_MS
  ) {
    return null;
  }
  return {
    id: typeof parsed.id === "string" && parsed.id ? parsed.id : newRequestId(),
    raw: parsed.raw.slice(0, 1000),
    tags: Array.isArray(parsed.tags)
      ? parsed.tags.filter((tag): tag is string => typeof tag === "string").slice(0, 3)
      : [],
    anonymous: Boolean(parsed.anonymous),
    commentsClosed: Boolean(parsed.commentsClosed),
    thingType:
      parsed.thingType === "confession" || parsed.thingType === "question"
        ? parsed.thingType
        : null,
    savedAt: parsed.savedAt,
  };
}

function readDrafts(userId: string): DropDraft[] {
  const drafts: DropDraft[] = [];
  try {
    const stored = window.localStorage.getItem(draftsKey(userId));
    if (stored) {
      const list = JSON.parse(stored) as unknown;
      if (Array.isArray(list)) {
        for (const item of list) {
          const draft = normalizeDraft(item);
          if (draft) drafts.push(draft);
        }
      }
    }
    const legacy = window.localStorage.getItem(legacyDraftKey(userId));
    if (legacy) {
      const draft = normalizeDraft({ ...(JSON.parse(legacy) as object), id: undefined });
      if (draft) drafts.push(draft);
      window.localStorage.removeItem(legacyDraftKey(userId));
    }
  } catch {
    return drafts;
  }
  return drafts.sort((a, b) => b.savedAt - a.savedAt).slice(0, MAX_DRAFTS);
}

function writeDrafts(userId: string, drafts: DropDraft[]): boolean {
  try {
    if (drafts.length === 0) window.localStorage.removeItem(draftsKey(userId));
    else window.localStorage.setItem(draftsKey(userId), JSON.stringify(drafts));
    return true;
  } catch {
    return false;
  }
}

function formatDraftTime(savedAt: number): string {
  const date = new Date(savedAt);
  const time = date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  if (date.toDateString() === new Date().toDateString()) return `today, ${time}`;
  return `${date.toLocaleDateString([], { day: "numeric", month: "short" })}, ${time}`;
}

export const Route = createFileRoute("/_authenticated/drop")({
  head: () => ({ meta: [{ title: "Drop a Thing · SameThing." }] }),
  component: DropPage,
});

function DropPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const drop = useServerFn(dropThing);
  const schedule = useServerFn(scheduleThing);
  const [scheduleOn, setScheduleOn] = useState(false);
  const [publishAt, setPublishAt] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const addTag = useServerFn(addCustomTag);
  const fetchProfile = useServerFn(getMyProfile);
  const suggest = useServerFn(suggestTags);
  const scan = useServerFn(scanContent);

  const [warnings, setWarnings] = useState<string[]>([]);
  const [blocked, setBlocked] = useState(false);

  const [raw, setRaw] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [suggested, setSuggested] = useState<string[]>([]);
  const [suggestedType, setSuggestedType] = useState<"confession" | "question" | null>(null);
  const [thinking, setThinking] = useState(false);
  const [anonymous, setAnonymous] = useState(false);
  const [visibility, setVisibility] = useState<ThingVisibility>("public");
  const [commentAudience, setCommentAudience] = useState<CommentAudience>("everyone");
  const [commentsClosed, setCommentsClosed] = useState(false);
  const [thingType, setThingType] = useState<"confession" | "question" | null>(null);
  const [newTag, setNewTag] = useState("");
  const [addingTag, setAddingTag] = useState(false);
  const [dropComplete, setDropComplete] = useState(false);
  const [noticeDismissed, setNoticeDismissed] = useState(false);
  const [noticeLoadedFor, setNoticeLoadedFor] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<DropDraft[]>([]);
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);
  const [draftToDelete, setDraftToDelete] = useState<string | null>(null);
  const [placeholder, setPlaceholder] = useState("The exact thought, fear, habit, or moment.");
  const [forbiddenWords, setForbiddenWords] = useState<string[]>([]);
  const forbiddenSignatureRef = useRef("");
  const placeholderTouched = useRef(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scanRunRef = useRef(0);
  const pendingRequestRef = useRef<PendingRequest | null>(null);
  const [delivery, setDelivery] = useState<"idle" | "unconfirmed">("idle");
  const [online, setOnline] = useState(true);

  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  const { data: profileData } = useQuery({
    queryKey: ["my-profile"],
    queryFn: () => fetchProfile(),
  });
  const customTags: string[] =
    (profileData?.profile as { custom_tags?: string[] } | null)?.custom_tags ?? EMPTY_TAGS;
  const isPremium = effectivePlan(profileData?.profile) === "premium";
  const tagLimit = isPremium ? 15 : 5;
  const userId = (profileData?.profile as { id?: string } | null)?.id;

  useEffect(() => {
    if (!userId) return;
    try {
      setNoticeDismissed(
        window.localStorage.getItem(`drop-privacy-notice:${userId}`) === "dismissed",
      );
    } catch {
      setNoticeDismissed(false);
    } finally {
      setNoticeLoadedFor(userId);
    }
  }, [userId]);

  // Load the saved drafts once the signed-in user is known.
  useEffect(() => {
    if (!userId) return;
    const stored = readDrafts(userId);
    setDrafts(stored);
    writeDrafts(userId, stored);
  }, [userId]);

  const saveAsDraft = () => {
    if (!userId) return;
    if (!raw.trim()) {
      toast.error("Write something to save first.");
      return;
    }
    const draft: DropDraft = {
      id: activeDraftId ?? newRequestId(),
      raw,
      tags,
      anonymous,
      commentsClosed,
      thingType,
      savedAt: Date.now(),
    };
    const next = [draft, ...drafts.filter((item) => item.id !== draft.id)].slice(0, MAX_DRAFTS);
    if (!writeDrafts(userId, next)) {
      toast.error("Drafts can’t be saved in this browser.");
      return;
    }
    setDrafts(next);
    setActiveDraftId(draft.id);
    toast.success("Saved as draft.");
  };

  const resetForm = () => {
    setEditingId(null);
    setRaw("");
    setTags([]);
    setThingType(null);
    setAnonymous(false);
    setCommentsClosed(false);
    setVisibility("public");
    setCommentAudience("everyone");
    setScheduleOn(false);
    setPublishAt("");
    setActiveDraftId(null);
  };

  const editScheduled = async (item: ScheduledItem) => {
    if (item.id === editingId) return;
    if (
      raw.trim() &&
      !(await confirmDialog("Replace what's in the form with this scheduled Thing?"))
    ) {
      return;
    }
    const d = new Date(item.publish_at);
    const pad = (n: number) => String(n).padStart(2, "0");
    setEditingId(item.id);
    setActiveDraftId(null);
    setRaw(item.raw_text);
    setTags(item.tags);
    setAnonymous(item.is_anonymous);
    setCommentsClosed(item.comments_closed);
    setVisibility(item.visibility);
    setCommentAudience(item.comment_audience ?? "everyone");
    setThingType(item.thing_type);
    setScheduleOn(true);
    setPublishAt(
      `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`,
    );
    placeholderTouched.current = true;
    window.scrollTo({ top: 0, behavior: "smooth" });
    document.getElementById("drop-title")?.scrollIntoView({ behavior: "smooth" });
  };

  const openDraft = async (draft: DropDraft) => {
    const unsaved =
      raw.trim() &&
      !drafts.some((item) => item.raw === raw && item.tags.join("|") === tags.join("|"));
    if (unsaved && !(await confirmDialog("Replace what you've written with this draft?"))) return;
    if (editingId) resetForm();
    setRaw(draft.raw);
    setTags(draft.tags);
    setAnonymous(draft.anonymous);
    setCommentsClosed(draft.commentsClosed);
    setThingType(draft.thingType ?? null);
    setActiveDraftId(draft.id);
    placeholderTouched.current = true;
  };

  const removeDraft = (id: string) => {
    if (!userId) return;
    const next = drafts.filter((item) => item.id !== id);
    writeDrafts(userId, next);
    setDrafts(next);
    if (activeDraftId === id) setActiveDraftId(null);
    toast.success("Draft deleted.");
  };

  const dismissPrivacyNotice = () => {
    if (!userId) return;
    setNoticeDismissed(true);
    try {
      window.localStorage.setItem(`drop-privacy-notice:${userId}`, "dismissed");
    } catch {
      // Keep the notice dismissed for this mounted screen if storage is unavailable.
    }
  };

  // Debounced deterministic draft checks (everyone) plus AI tag/type suggestions (Premium only).
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    const runId = ++scanRunRef.current;
    if (raw.trim().length < 3) {
      setSuggested([]);
      setSuggestedType(null);
      setThinking(false);
      setWarnings([]);
      setBlocked(false);
      setForbiddenWords([]);
      forbiddenSignatureRef.current = "";
      return;
    }
    setThinking(true);
    debounceRef.current = setTimeout(async () => {
      try {
        const [tagRes, scanRes] = await Promise.all([
          isPremium && raw.trim().length >= 8
            ? suggest({ data: { text: raw, extra_tags: customTags } })
            : Promise.resolve({ tags: [] as string[], type: null }),
          scan({ data: { text: raw } }),
        ]);
        if (runId !== scanRunRef.current) return;
        setSuggested(tagRes.tags ?? []);
        setSuggestedType(tagRes.type ?? null);
        setWarnings(scanRes.warnings ?? []);
        setBlocked(!!scanRes.block);
        const nextForbiddenWords = scanRes.forbiddenWords ?? [];
        const signature = nextForbiddenWords.join("|");
        if (signature && signature !== forbiddenSignatureRef.current) pulseHaptic(12);
        forbiddenSignatureRef.current = signature;
        setForbiddenWords(nextForbiddenWords);
      } catch {
        if (runId !== scanRunRef.current) return;
        setSuggested([]);
        setSuggestedType(null);
        setWarnings([]);
        setBlocked(false);
        setForbiddenWords([]);
        forbiddenSignatureRef.current = "";
      } finally {
        if (runId === scanRunRef.current) setThinking(false);
      }
    }, 700);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [raw, suggest, scan, customTags, isPremium]);

  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const prompts = [
      "The exact thought, fear, habit, or moment.",
      "Use @username to mention someone.",
      "Use #tag to tag something.",
    ];
    let promptIndex = 0;
    let characterIndex = 0;
    let deleting = false;
    let finalReplay = false;
    let timer: number;
    const tick = () => {
      if (placeholderTouched.current) return;
      const prompt = prompts[promptIndex];
      characterIndex += deleting ? -1 : 1;
      setPlaceholder(prompt.slice(0, characterIndex));
      const delay = deleting ? 28 : 55;
      if (!deleting && characterIndex === prompt.length) {
        if (finalReplay && promptIndex === 0) return;
        deleting = true;
      } else if (deleting && characterIndex === 0) {
        deleting = false;
        if (promptIndex === prompts.length - 1) {
          finalReplay = true;
          promptIndex = 0;
        } else {
          promptIndex += 1;
        }
      }
      timer = window.setTimeout(tick, !deleting && characterIndex === prompt.length ? 1100 : delay);
    };
    timer = window.setTimeout(tick, 55);
    return () => window.clearTimeout(timer);
  }, []);

  const stopPlaceholder = () => {
    placeholderTouched.current = true;
    setPlaceholder("The exact thought, fear, habit, or moment.");
  };

  const toggleTag = (t: string) => {
    setTags((cur) =>
      cur.includes(t) ? cur.filter((x) => x !== t) : cur.length >= 3 ? cur : [...cur, t],
    );
  };

  const handleAddTag = async () => {
    const t = newTag.trim().toLowerCase();
    if (!t) return;
    if (customTags.length >= tagLimit) {
      toast.error(
        isPremium
          ? `Tag limit reached (${tagLimit}).`
          : `SimpleThing. limit reached (${tagLimit}). ✦ PremiumThing. gives you 15.`,
      );
      return;
    }
    if (!/^[a-z0-9 _-]+$/.test(t)) {
      toast.error("Letters, numbers, dashes only.");
      return;
    }
    setAddingTag(true);
    const res = await addTag({ data: { tag: t } });
    setAddingTag(false);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    setNewTag("");
    toast.success(res.cost ? `Tag saved · −${res.cost} credits.` : "Tag saved.");
    void qc.invalidateQueries({ queryKey: ["my-profile"] });
    setTags((cur) => (cur.includes(t) || cur.length >= 3 ? cur : [...cur, t]));
  };

  const m = useMutation({
    mutationFn: async () => {
      if (scheduleOn) {
        const when = new Date(publishAt);
        if (Number.isNaN(when.getTime())) throw new DefinitiveError("Pick a date and time.");
        // The current minute is allowed; anything before it is not.
        if (when.getTime() < new Date().setSeconds(0, 0)) {
          throw new DefinitiveError("Pick a time in the future.");
        }
        const res = await schedule({
          data: {
            id: editingId ?? undefined,
            raw_text: raw,
            tags,
            is_anonymous: anonymous,
            comments_closed: commentsClosed,
            visibility,
            comment_audience: commentAudience,
            publish_at: when.toISOString(),
            thing_type: thingType,
          },
        });
        if (res.error) throw new DefinitiveError(res.error);
        return null;
      }
      // One id per attempt. It is reused for retries of the same content, so if the first
      // request reached the server but its answer was lost, the retry returns that Thing
      // instead of creating a second one.
      const signature = JSON.stringify([
        raw,
        tags,
        anonymous,
        commentsClosed,
        visibility,
        commentAudience,
        thingType,
      ]);
      let pending =
        pendingRequestRef.current ?? (userId ? pendingRequestStore.read(pendingKey(userId)) : null);
      if (!pending || pending.signature !== signature) {
        pending = { id: newRequestId(), signature };
      }
      pendingRequestRef.current = pending;
      if (userId) pendingRequestStore.write(pendingKey(userId), pending);

      const res = await withTimeout(
        drop({
          data: {
            raw_text: raw,
            tags,
            is_anonymous: anonymous,
            comments_closed: commentsClosed,
            visibility,
            comment_audience: commentAudience,
            client_request_id: pending.id,
            thing_type: thingType,
          },
        }),
      );
      // The server answered, so the outcome is known either way.
      pendingRequestRef.current = null;
      if (userId) pendingRequestStore.clear(pendingKey(userId));
      if (res.error) throw new DefinitiveError(res.error);
      return res.thing;
    },
    onSuccess: () => {
      setDelivery("idle");
      if (userId && activeDraftId) {
        const next = drafts.filter((item) => item.id !== activeDraftId);
        writeDrafts(userId, next);
        setDrafts(next);
        setActiveDraftId(null);
      }
      if (scheduleOn) {
        toast.success(editingId ? "Changes saved." : "Scheduled.");
        resetForm();
        void qc.invalidateQueries({ queryKey: ["scheduled-things"] });
        return;
      }
      setDropComplete(true);
      toast.success("Dropped.");
      window.setTimeout(() => navigate({ to: "/" }), 420);
    },
    onError: (e: Error) => {
      if (isUnknownOutcome(e)) {
        // Keep the request id; the next tap is a safe retry.
        setDelivery("unconfirmed");
        toast.warning("Connection lost. We couldn't confirm your post.");
        return;
      }
      setDelivery("idle");
      toast.error(serverErrorMessage(e, "Something went wrong. Please try again."));
    },
  });

  const charCount = raw.length;
  const isSuggested = (t: string) => suggested.includes(t) && !tags.includes(t);

  return (
    <OnboardingGate>
      <AppShell>
        <h1 id="drop-title" className="brand-mark scroll-mt-24 text-4xl text-foreground">
          Drop a Thing<span className="dot">.</span>
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">What did you think only you felt?</p>

        <div className="mt-5 space-y-4">
          {editingId && (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-accent/40 bg-accent/10 px-4 py-3">
              <p className="text-sm text-foreground">Editing a scheduled Thing</p>
              <button
                type="button"
                onClick={resetForm}
                disabled={m.isPending}
                className="rounded-full border border-border bg-background px-3 py-1.5 text-xs text-foreground"
              >
                Cancel
              </button>
            </div>
          )}
          <div>
            <Label
              htmlFor="raw"
              className="text-xs uppercase tracking-widest text-muted-foreground"
            >
              The thing
            </Label>
            <div onFocus={stopPlaceholder} onTouchStart={stopPlaceholder}>
              <MentionTextarea
                value={raw}
                onChange={setRaw}
                maxLength={1000}
                placeholder={placeholder}
                className="mt-1 min-h-[140px] resize-none bg-card font-serif text-lg italic placeholder:not-italic placeholder:font-sans placeholder:text-base placeholder:text-muted-foreground"
              />
            </div>
            <div className="mt-1 flex justify-between text-[11px] uppercase tracking-widest text-muted-foreground">
              <span>{charCount}/1000</span>
              {isPremium && thinking && (
                <span className="flex items-center gap-1">
                  <span className="ai-dot" />
                  <span className="ai-dot" />
                  <span className="ai-dot" />
                  <span className="ml-1">reading…</span>
                </span>
              )}
            </div>
            <AlertDialog
              open={Boolean(userId && noticeLoadedFor === userId && !noticeDismissed)}
              onOpenChange={(open) => {
                if (!open) dismissPrivacyNotice();
              }}
            >
              <AlertDialogContent className="max-w-sm rounded-2xl border-border bg-card">
                <AlertDialogHeader>
                  <AlertDialogTitle className="brand-mark text-2xl font-normal">
                    Before you share
                  </AlertDialogTitle>
                  <AlertDialogDescription className="text-left text-sm leading-relaxed">
                    For Premium accounts, text of 8 or more characters is sent to Cloudflare while
                    you type for optional tag and Confession/Question type suggestions. You choose
                    whether to apply them; AI does not review or classify posted Things. Your post
                    may include personal or sensitive details. Read our{" "}
                    <Link to="/privacy" className="underline underline-offset-2">
                      Privacy Policy
                    </Link>
                    .
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogAction
                    onClick={dismissPrivacyNotice}
                    className="rounded-full bg-accent text-accent-foreground hover:bg-accent/90"
                  >
                    Got it
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
            {warnings.length > 0 && (
              <div
                className={cn(
                  "mt-2 rounded-xl border px-3 py-2 text-xs",
                  blocked
                    ? "border-destructive/60 bg-destructive/10 text-destructive"
                    : "border-amber-500/50 bg-amber-500/10 text-amber-600 dark:text-amber-400",
                )}
              >
                {forbiddenWords.length > 0 ? (
                  <p>
                    The forbidden word was used! You received a warning.{" "}
                    {forbiddenWords.map((word) => (
                      <span
                        key={word}
                        className="ml-1 inline-flex rounded-md border border-destructive/40 bg-destructive/10 px-1.5 py-0.5 font-mono text-[12px] text-destructive"
                      >
                        @{word}
                      </span>
                    ))}
                  </p>
                ) : (
                  warnings.map((w, i) => <p key={i}>· {w}</p>)
                )}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-border bg-card p-4">
            <div className="mb-2 flex items-center justify-between">
              <Label className="text-xs uppercase tracking-widest text-muted-foreground">
                Tags
              </Label>
              <span className="text-[11px] uppercase tracking-widest text-muted-foreground">
                {tags.length}/3
              </span>
            </div>
            <div className="mb-2 flex flex-wrap items-center gap-2 text-[11px] uppercase tracking-widest text-muted-foreground">
              {isPremium && suggested.length > 0 && (
                <span className="flex items-center gap-1 text-accent">
                  <Sparkles className="h-3 w-3" /> ai suggestions ready — tap to accept
                </span>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {TAGS.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => toggleTag(t)}
                  className={cn(
                    "rounded-full border px-3 py-1 text-xs lowercase tracking-wide transition-colors",
                    tags.includes(t)
                      ? "border-accent bg-accent/15 text-accent"
                      : isSuggested(t)
                        ? "border-accent/50 bg-accent/5 text-accent"
                        : "border-border text-muted-foreground hover:text-foreground",
                  )}
                >
                  {isSuggested(t) && <Sparkles className="mr-1 inline h-3 w-3" />}
                  {t}
                </button>
              ))}
              {customTags.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => toggleTag(t)}
                  className={cn(
                    "rounded-full border px-3 py-1 text-xs lowercase tracking-wide transition-colors",
                    tags.includes(t)
                      ? "border-accent bg-accent/15 text-accent"
                      : isSuggested(t)
                        ? "border-accent/50 bg-accent/5 text-accent border-dashed"
                        : "border-dashed border-border text-muted-foreground hover:text-foreground",
                  )}
                >
                  {isSuggested(t) && <Sparkles className="mr-1 inline h-3 w-3" />}
                  {t}
                </button>
              ))}
            </div>
            <div className="mt-3 flex gap-2">
              <Input
                value={newTag}
                onChange={(e) => setNewTag(e.target.value.slice(0, 24))}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void handleAddTag();
                  }
                }}
                placeholder="add your own tag…"
                className="h-9 flex-1 bg-background text-sm"
              />
              <Button
                type="button"
                onClick={() => void handleAddTag()}
                disabled={addingTag || !newTag.trim()}
                size="sm"
                variant="secondary"
                className="h-9 gap-1"
              >
                <Plus className="h-3.5 w-3.5" /> add
              </Button>
            </div>
            <div className="mt-3 flex items-center justify-between">
              <Label className="text-xs uppercase tracking-widest text-muted-foreground">
                Custom tags
              </Label>
              <span className="text-[11px] uppercase tracking-widest text-muted-foreground">
                {customTags.length}/{tagLimit}
              </span>
            </div>
            {!isPremium && customTags.length < tagLimit && (
              <p className="mt-1 text-[11px] text-muted-foreground">
                {customTags.length === 0
                  ? "Your first custom tag is free, then 2 Same Credits each."
                  : "Next custom tag: 2 Same Credits."}
              </p>
            )}
          </div>

          <div className="space-y-3 rounded-2xl border border-border bg-card p-4">
            <div>
              <Label className="text-xs uppercase tracking-widest text-muted-foreground">
                Who can see this
              </Label>
              <div className="mt-2">
                <VisibilityPicker value={visibility} onChange={setVisibility} />
              </div>
            </div>
            <div>
              <Label className="text-xs uppercase tracking-widest text-muted-foreground">
                Who can comment
              </Label>
              <div className="mt-2">
                <CommentAudiencePicker value={commentAudience} onChange={setCommentAudience} />
              </div>
            </div>
            <div>
              <Label className="text-xs uppercase tracking-widest text-muted-foreground">
                Type
              </Label>
              <div
                role="radiogroup"
                aria-label="Thing type"
                className="mt-2 grid grid-cols-2 gap-1.5"
              >
                {(
                  [
                    { value: "confession", label: "Confession", Icon: Heart },
                    { value: "question", label: "Question", Icon: MessageCircle },
                  ] as const
                ).map(({ value, label, Icon }) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={thingType === value}
                    onClick={() => setThingType((current) => (current === value ? null : value))}
                    className={cn(
                      "flex items-center justify-center gap-1.5 rounded-full border px-2 py-2 text-xs transition-colors",
                      thingType === value
                        ? "border-foreground bg-foreground text-background"
                        : "border-border text-muted-foreground hover:bg-secondary",
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" /> {label}
                    {isPremium && !thingType && suggestedType === value && (
                      <Sparkles className="h-3 w-3" aria-label="AI suggestion" />
                    )}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground">
                {thingType === "confession"
                  ? "Shared as a confession. Tap again to clear."
                  : thingType === "question"
                    ? "Shared as a question. Tap again to clear."
                    : isPremium && suggestedType
                      ? `AI suggests ${suggestedType === "question" ? "Question" : "Confession"} — tap to accept.`
                      : "Optional. Tap one to label your Thing."}
              </p>
            </div>
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm text-foreground">Post anonymously</p>
                <p className="text-xs text-muted-foreground">Your username stays hidden.</p>
              </div>
              <Switch
                checked={anonymous}
                onCheckedChange={setAnonymous}
                aria-label="Post anonymously"
              />
            </div>
            <ToggleRow
              label="Close to comments"
              hint="No one can comment on this thing."
              checked={commentsClosed}
              onChange={setCommentsClosed}
            />
            {!editingId && (
              <ToggleRow
                label="Schedule for later"
                hint="Posts automatically at the time you pick."
                checked={scheduleOn}
                onChange={setScheduleOn}
              />
            )}
            {scheduleOn && (
              <SchedulePicker
                value={publishAt}
                onChange={setPublishAt}
                keepTime={Boolean(editingId)}
              />
            )}
          </div>

          <ScheduledThings
            editingId={editingId}
            onEdit={editScheduled}
            onRemoved={(id) => {
              if (id === editingId) resetForm();
            }}
          />

          {drafts.length > 0 && (
            <section className="rounded-2xl border border-border bg-card p-4" aria-label="Drafts">
              <div className="flex items-center justify-between">
                <Label className="text-xs uppercase tracking-widest text-muted-foreground">
                  Drafts
                </Label>
                <span className="text-[11px] uppercase tracking-widest text-muted-foreground">
                  {drafts.length}
                </span>
              </div>
              <ul className="mt-3 space-y-2">
                {drafts.map((draft) => (
                  <li
                    key={draft.id}
                    className={cn(
                      "flex items-stretch gap-1 rounded-xl border bg-background transition-colors",
                      draft.id === activeDraftId ? "border-accent/60" : "border-border",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => openDraft(draft)}
                      className="pressable flex min-w-0 flex-1 items-start gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-secondary/60"
                    >
                      <FileText
                        className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 block text-sm leading-5 text-foreground">
                          {draft.raw.trim()}
                        </span>
                        <span className="mt-1 block truncate text-[11px] uppercase tracking-widest text-muted-foreground">
                          {draft.tags.length ? draft.tags.join(" · ") + " · " : ""}
                          {formatDraftTime(draft.savedAt)}
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-label="Delete draft"
                      onClick={() => setDraftToDelete(draft.id)}
                      className="pressable shrink-0 rounded-xl px-3 text-muted-foreground transition-colors hover:text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <AlertDialog
            open={draftToDelete !== null}
            onOpenChange={(open) => {
              if (!open) setDraftToDelete(null);
            }}
          >
            <AlertDialogContent className="max-w-sm rounded-2xl border-border bg-card">
              <AlertDialogHeader>
                <AlertDialogTitle className="brand-mark text-2xl font-normal">
                  Delete this draft?
                </AlertDialogTitle>
                <AlertDialogDescription className="text-left text-sm leading-relaxed">
                  The saved copy on this device will be removed. This can’t be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel className="rounded-full">Keep draft</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => {
                    if (draftToDelete) removeDraft(draftToDelete);
                    setDraftToDelete(null);
                  }}
                  className="rounded-full bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  Delete draft
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          {(!online || delivery === "unconfirmed") && !dropComplete && (
            <p
              role="status"
              className="rounded-xl border border-border bg-card px-3 py-2.5 text-xs leading-5 text-muted-foreground"
            >
              {delivery === "unconfirmed"
                ? "Connection lost, so we can't tell if your Thing was posted. Tap “Retry safely”: it will never post twice."
                : "You're offline. Tap “Save as Draft” to keep your text on this device."}
            </p>
          )}

          <div className="grid grid-cols-[auto_1fr] gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={saveAsDraft}
              disabled={m.isPending || dropComplete || !raw.trim()}
              className="pressable h-10 gap-1.5 rounded-full border-border bg-transparent px-4 text-xs font-medium text-muted-foreground hover:border-accent hover:bg-transparent hover:text-foreground disabled:opacity-40"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" /> Save as Draft
            </Button>
            <Button
              onClick={() => {
                if (m.isPending) return;
                if (raw.trim().length < 3) {
                  toast.error("Write your thing first (at least 3 characters).");
                  return;
                }
                if (tags.length < 1) {
                  toast.error("Pick at least 1 tag.");
                  return;
                }
                if (tags.length > 3) {
                  toast.error("Up to 3 tags only.");
                  return;
                }
                if (blocked) {
                  toast.error(warnings[0] ?? "Please fix the highlighted issue.");
                  return;
                }
                m.mutate();
              }}
              disabled={
                m.isPending ||
                thinking ||
                raw.trim().length < 3 ||
                tags.length < 1 ||
                tags.length > 3 ||
                blocked
              }
              data-inactive={
                m.isPending ||
                thinking ||
                raw.trim().length < 3 ||
                tags.length < 1 ||
                tags.length > 3 ||
                blocked
                  ? "true"
                  : undefined
              }
              className={cn(
                "pressable drop-action h-10 w-full rounded-full bg-accent py-0 text-sm font-medium text-accent-foreground hover:bg-accent/90 data-[inactive=true]:bg-muted data-[inactive=true]:text-muted-foreground data-[inactive=true]:hover:bg-muted",
                dropComplete && "drop-action-success",
              )}
            >
              {dropComplete ? (
                "Dropped."
              ) : m.isPending ? (
                delivery === "unconfirmed" ? (
                  "Checking…"
                ) : (
                  "Posting…"
                )
              ) : delivery === "unconfirmed" ? (
                "Retry safely"
              ) : thinking ? (
                "Checking…"
              ) : blocked ? (
                "Fix issues to drop"
              ) : (
                <>
                  {editingId ? "Save changes" : scheduleOn ? "Schedule it" : "Drop it"}{" "}
                  <ArrowRight aria-hidden="true" className="ml-1 inline h-3.5 w-3.5" />
                </>
              )}
            </Button>
          </div>
        </div>
      </AppShell>
    </OnboardingGate>
  );
}

function ToggleRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  const id = `toggle-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  return (
    <div className="flex items-center justify-between gap-3">
      <div>
        <Label htmlFor={id} className="text-sm text-foreground">
          {label}
        </Label>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onChange} aria-label={label} />
    </div>
  );
}
