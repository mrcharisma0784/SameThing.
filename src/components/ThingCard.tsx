import { useEffect, useMemo, useRef, useState } from "react";
import {
  VISIBILITY_OPTIONS,
  visibilityOption,
  type ThingVisibility,
  COMMENT_OPTIONS,
  type CommentAudience,
} from "@/components/VisibilityPicker";
import { menuPlacementStyle, useMenuPlacement } from "@/hooks/use-menu-placement";
import { createPortal } from "react-dom";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  BarChart3,
  Bookmark,
  ChevronLeft,
  Eye,
  EyeOff,
  Heart,
  HeartOff,
  MessageCircle,
  MessageSquare,
  MessageSquareOff,
  MoreHorizontal,
  Pencil,
  Pin,
  PinOff,
  Rocket,
  Share2,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Archive,
  Check,
} from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  boostThing,
  deleteThing,
  getMyPinnedThing,
  restoreThing,
  ARCHIVE_RETENTION_DAYS,
  likeThing,
  reportTarget,
  setPinnedThing,
  unlikeThing,
  getCommentAudience,
  updateThing,
  voteOnThing,
} from "@/lib/api/things.functions";
import { useAuth } from "@/hooks/use-auth";
import { useSavedThing } from "@/hooks/use-saved-thing";
import { effectivePlan } from "@/lib/premium";
import { isLabThingActive } from "@/lib/test-user";
import { supabase } from "@/integrations/supabase/client";
import { formatCount, isBadgeActive, relativeTime, similarityLabel } from "@/lib/thing-helpers";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { DefinitiveError, isUnknownOutcome, withTimeout } from "@/lib/safe-retry";
import { renderWithMentions } from "@/components/MentionTextarea";
import { ProfileGlyph } from "@/components/ProfileGlyph";
import { useValidMentions } from "@/hooks/use-valid-mentions";
import { MyThingShareModal } from "@/components/MyThingShareModal";
import { InterestPicker } from "@/components/InterestPicker";
import type { InterestKind } from "@/hooks/use-interests";
import { authSearchFor } from "@/lib/auth-redirect";
import { BOOST_CREDIT_COSTS } from "@/lib/api/credits.functions";
import { serverErrorMessage } from "@/lib/user-errors";

export type ThingCardData = {
  id: string;
  title: string | null;
  simplified_text: string;
  language?: string;
  thing_type?: "confession" | "question" | null;
  tags?: string[];
  is_anonymous?: boolean;
  /** Set by the server on a public profile when this is the person's pinned Thing. */
  is_pinned?: boolean;
  is_open_to_chat?: boolean;
  comments_closed?: boolean;
  hide_likes?: boolean;
  hide_votes?: boolean;
  visibility?: string | null;
  same_count: number | null;
  nah_count: number | null;
  total_votes: number | null;
  similarity_score: number | null;
  comment_count: number;
  like_count: number | null;
  liked_by_me?: boolean;
  /** Sent by the feed in bulk. undefined means "load it yourself". */
  my_vote?: "same" | "nah" | null;
  is_rare_thing?: boolean;
  created_at: string;
  deleted_at?: string | null;
  boosted_at?: string | null;
  boosted_until?: string | null;
  boost_duration_hours?: number | null;
  share_palette?: string | null;
  share_font?: string | null;
  user_id?: string | null;
  is_mine?: boolean;
  author?: {
    username: string;
    emoji: string;
    avatar_url?: string | null;
    plan?: string;
  } | null;
};

export function ThingCard({
  thing,
  featured = false,
  showInterestControls = false,
  onUpdate,
}: {
  thing: ThingCardData;
  featured?: boolean;
  /** Adds "Interested" / "Not interested" to the menu (feed only). */
  showInterestControls?: boolean;
  onUpdate?: (next: Partial<ThingCardData>) => void;
}) {
  const { user, profile, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const vote = useServerFn(voteOnThing);
  const report = useServerFn(reportTarget);
  const like = useServerFn(likeThing);
  const unlike = useServerFn(unlikeThing);
  const update = useServerFn(updateThing);
  const loadCommentAudience = useServerFn(getCommentAudience);
  const [commentAudience, setCommentAudience] = useState<CommentAudience | null>(null);
  const pinFn = useServerFn(setPinnedThing);
  const pinnedFn = useServerFn(getMyPinnedThing);
  const remove = useServerFn(deleteThing);
  const restore = useServerFn(restoreThing);
  const boost = useServerFn(boostThing);
  const [local, setLocal] = useState(thing);
  const savedState = useSavedThing(thing.id);
  const [reportOtherOpen, setReportOtherOpen] = useState(false);
  const [reportOtherReason, setReportOtherReason] = useState("");
  const [reportBusy, setReportBusy] = useState(false);
  const [userVote, setUserVote] = useState<"same" | "nah" | null>(null);
  const [likeBusy, setLikeBusy] = useState(false);
  // Set when a vote's result never arrived: shows a status line and keeps retrying safe.
  const [unconfirmedVote, setUnconfirmedVote] = useState<"same" | "nah" | null>(null);
  const [verifyingVote, setVerifyingVote] = useState(false);
  const voteLock = useRef(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [interestMode, setInterestMode] = useState<InterestKind | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [ownerActionBusy, setOwnerActionBusy] = useState(false);
  const [interactionFx, setInteractionFx] = useState<"same" | "nah" | "like" | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuPanelRef = useRef<HTMLDivElement>(null);
  const menuPlacement = useMenuPlacement(menuOpen, menuRef, menuPanelRef, [
    interestMode,
    editOpen,
    commentAudience,
  ]);
  const interactionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mentionTexts = useMemo(() => [local.simplified_text], [local.simplified_text]);
  const validMentions = useValidMentions(mentionTexts);

  const triggerInteractionFx = (kind: "same" | "nah" | "like") => {
    setInteractionFx(kind);
    if (interactionTimer.current) clearTimeout(interactionTimer.current);
    interactionTimer.current = setTimeout(() => setInteractionFx(null), 520);
  };

  useEffect(() => {
    return () => {
      if (interactionTimer.current) clearTimeout(interactionTimer.current);
    };
  }, []);

  useEffect(() => {
    setLocal(thing);
  }, [thing]);

  const isOwn = Boolean(local.is_mine || (user && local.user_id && local.user_id === user.id));
  // Which of my Things is pinned to my profile. One shared request for all of my cards.
  const { data: pinData } = useQuery({
    queryKey: ["my-pinned-thing"],
    queryFn: () => pinnedFn(),
    enabled: isOwn && Boolean(user),
    staleTime: 60_000,
  });
  const isPinned = isOwn && pinData ? pinData.pinnedThingId === local.id : Boolean(local.is_pinned);

  // Load user's existing vote (skip if it's our own thing — owners can't vote)
  useEffect(() => {
    if (!user || isOwn) {
      setUserVote(null);
      return;
    }
    // The feed already told us (one query for the whole page), so skip the per-card request.
    if (thing.my_vote !== undefined) {
      setUserVote(thing.my_vote);
      return;
    }
    let cancelled = false;
    supabase
      .from("votes")
      .select("vote_type")
      .eq("thing_id", thing.id)
      .eq("user_id", user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled) setUserVote((data?.vote_type as "same" | "nah") ?? null);
      });
    return () => {
      cancelled = true;
    };
  }, [user, thing.id, thing.my_vote, isOwn]);

  // Back to the main menu once it has faded out.
  useEffect(() => {
    if (menuOpen) return;
    const t = setTimeout(() => setInterestMode(null), 250);
    return () => clearTimeout(t);
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    const h = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    window.addEventListener("mousedown", h);
    return () => window.removeEventListener("mousedown", h);
  }, [menuOpen]);

  const applyVoteSuccess = (vote_type: "same" | "nah", updated?: Partial<ThingCardData> | null) => {
    setUnconfirmedVote(null);
    setUserVote(vote_type);
    triggerInteractionFx(vote_type);
    if (updated) {
      const next = { ...local, ...updated };
      setLocal(next);
      onUpdate?.(updated);
    }
    void qc.invalidateQueries({ queryKey: ["feed"], refetchType: "none" });
    void qc.invalidateQueries({ queryKey: ["thing", local.id] });
  };

  const m = useMutation({
    mutationFn: async (vote_type: "same" | "nah") => {
      const res = await withTimeout(vote({ data: { thing_id: local.id, vote_type } }));
      if (res.error) throw new DefinitiveError(res.error);
      return { vote_type, thing: res.thing };
    },
    onSuccess: ({ vote_type, thing: updated }) => applyVoteSuccess(vote_type, updated),
    onError: async (e: Error, vote_type) => {
      if (!isUnknownOutcome(e)) {
        setUnconfirmedVote(null);
        toast.error(serverErrorMessage(e, "Something went wrong. Please try again."));
        return;
      }
      // The answer never arrived. Ask the database what actually happened.
      setVerifyingVote(true);
      try {
        const { data, error } = await supabase
          .from("votes")
          .select("vote_type")
          .eq("thing_id", local.id)
          .eq("user_id", user?.id ?? "")
          .maybeSingle();
        if (error) throw error;
        if (data?.vote_type === vote_type) {
          applyVoteSuccess(vote_type);
          toast.success("Your vote was counted.");
        } else {
          setUnconfirmedVote(vote_type);
        }
      } catch {
        setUnconfirmedVote(vote_type);
      } finally {
        setVerifyingVote(false);
      }
    },
    onSettled: () => {
      voteLock.current = false;
    },
  });

  const handleVote = (t: "same" | "nah") => {
    if (!user) {
      navigate({ to: "/auth", search: authSearchFor(`/thing/${local.id}`) });
      return;
    }
    // A ref (not state) so a fast double tap can't start two requests.
    if (voteLock.current || m.isPending || verifyingVote) return;
    voteLock.current = true;
    m.mutate(t);
  };

  const submitReport = async (reason: string) => {
    if (!user) {
      navigate({ to: "/auth", search: authSearchFor(`/thing/${local.id}`) });
      return;
    }
    setMenuOpen(false);
    const res = await report({ data: { target_type: "thing", target_id: local.id, reason } });
    if (res.error) {
      toast.error(res.error);
      return;
    }
    toast.success("Report sent to the admin team.");
  };

  const handleReport = async (reason: string) => {
    if (reason === "other") {
      setMenuOpen(false);
      setReportOtherReason("");
      setReportOtherOpen(true);
      return;
    }
    await submitReport(reason);
  };

  const submitOtherReport = async () => {
    if (!reportOtherReason.trim()) return;
    setReportBusy(true);
    await submitReport(reportOtherReason.trim());
    setReportBusy(false);
    setReportOtherOpen(false);
    setReportOtherReason("");
  };

  const openShare = () => {
    setMenuOpen(false);
    setEditOpen(false);
    setShareOpen(true);
  };

  useEffect(() => {
    if (!editOpen || !isOwn) return;
    let cancelled = false;
    void loadCommentAudience({ data: { id: local.id } })
      .then((res) => {
        if (!cancelled) setCommentAudience(res.audience);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [editOpen, isOwn, local.id, loadCommentAudience]);

  const ownerUpdate = async (patch: {
    is_anonymous?: boolean;
    comments_closed?: boolean;
    hide_likes?: boolean;
    hide_votes?: boolean;
    visibility?: ThingVisibility;
    comment_audience?: CommentAudience;
  }) => {
    if (!user || !isOwn) return;
    setOwnerActionBusy(true);
    const res = await update({ data: { id: local.id, ...patch } });
    setOwnerActionBusy(false);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    const next = { ...local, ...patch };
    setLocal(next);
    onUpdate?.(patch);
    if (patch.comment_audience) setCommentAudience(patch.comment_audience);
  };

  const togglePin = async () => {
    if (!user || !isOwn || local.is_anonymous) return;
    setOwnerActionBusy(true);
    try {
      const next = isPinned ? null : local.id;
      await pinFn({ data: { thing_id: next } });
      qc.setQueryData(["my-pinned-thing"], { pinnedThingId: next });
      setLocal((current) => ({ ...current, is_pinned: next !== null }));
      void qc.invalidateQueries({ queryKey: ["public-profile"] });
      void qc.invalidateQueries({ queryKey: ["my-pinned-thing"] });
      toast.success(next ? "Pinned to your profile." : "Unpinned from your profile.");
      setMenuOpen(false);
      setEditOpen(false);
    } catch (error) {
      toast.error(serverErrorMessage(error, "Couldn't update your pin. Please try again."));
    } finally {
      setOwnerActionBusy(false);
    }
  };

  const removeOwnThing = () => {
    setMenuOpen(false);
    setConfirmDeleteOpen(true);
  };

  const confirmRemoveOwnThing = async (mode: "archive" | "permanent") => {
    setOwnerActionBusy(true);
    const res = await remove({ data: { id: local.id, mode } });
    setOwnerActionBusy(false);
    setConfirmDeleteOpen(false);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    const deletedAt = res.thing?.deleted_at ?? new Date().toISOString();
    setLocal((current) => ({ ...current, deleted_at: deletedAt }));
    onUpdate?.({ deleted_at: deletedAt });
    setMenuOpen(false);
    void qc.invalidateQueries({ queryKey: ["archived-things"] });
    if (mode === "permanent") {
      toast.success("Thing deleted permanently.");
      await qc.invalidateQueries({ queryKey: ["feed"] });
      return;
    }
    const undoArchive = async () => {
      const restored = await restore({ data: { id: local.id } });
      if (restored.error) {
        toast.error(restored.error);
        return;
      }
      setLocal((current) => ({ ...current, deleted_at: null }));
      onUpdate?.({ deleted_at: null });
      toast.success("Thing restored.");
      void qc.invalidateQueries({ queryKey: ["archived-things"] });
      await qc.invalidateQueries({ queryKey: ["feed"] });
    };
    toast.success("Archived. Restore it anytime from Settings › My activity.", {
      duration: 9000,
      action: { label: "Undo", onClick: () => void undoArchive() },
    });
    await qc.invalidateQueries({ queryKey: ["feed"] });
  };

  const labThingActive = isLabThingActive(profile);
  const isPremium = effectivePlan(profile) === "premium";
  const credits = profile?.same_credits ?? 0;
  const boostCost = (duration_hours: 6 | 24 | 72) =>
    isPremium || labThingActive ? 0 : BOOST_CREDIT_COSTS[duration_hours];
  const canBoost =
    isPremium || labThingActive || credits >= Math.min(...Object.values(BOOST_CREDIT_COSTS));

  const boostOwnThing = async (duration_hours: 6 | 24 | 72) => {
    const cost = boostCost(duration_hours);
    if (!isPremium && !labThingActive && credits < cost) {
      toast.error(`You need ${cost} Same Credits for this Boost.`);
      return;
    }
    setOwnerActionBusy(true);
    const res = await boost({ data: { id: local.id, duration_hours } });
    setOwnerActionBusy(false);
    if (res.error) {
      toast.error(res.error);
      return;
    }
    const next = { ...local, ...res.thing };
    setLocal(next);
    onUpdate?.(res.thing ?? {});
    toast.success(
      cost > 0
        ? `MyThing. highlighted for ${duration_hours === 72 ? "3 days" : `${duration_hours} hours`} · −${cost} credits.`
        : `MyThing. highlighted for ${duration_hours === 72 ? "3 days" : `${duration_hours} hours`}.`,
    );
    setMenuOpen(false);
    setEditOpen(false);
    await refreshProfile();
    void qc.invalidateQueries({ queryKey: ["feed"] });
  };

  const handleLike = async () => {
    if (!user) {
      navigate({ to: "/auth", search: authSearchFor(`/thing/${local.id}`) });
      return;
    }
    if (likeBusy) return;
    const wasLiked = Boolean(local.liked_by_me);
    setLikeBusy(true);
    setLocal((current) => ({
      ...current,
      liked_by_me: !wasLiked,
      like_count:
        current.hide_likes && !isOwn
          ? null
          : Math.max(0, (current.like_count ?? 0) + (wasLiked ? -1 : 1)),
    }));
    const result = wasLiked
      ? await unlike({ data: { id: local.id } })
      : await like({ data: { thing_id: local.id } });
    setLikeBusy(false);
    if (result.error) {
      setLocal((current) => ({
        ...current,
        liked_by_me: wasLiked,
        like_count:
          current.hide_likes && !isOwn
            ? null
            : Math.max(0, (current.like_count ?? 0) + (wasLiked ? 1 : -1)),
      }));
      toast.error(result.error);
      return;
    }
    onUpdate?.({
      liked_by_me: !wasLiked,
      like_count:
        local.hide_likes && !isOwn
          ? null
          : Math.max(0, (local.like_count ?? 0) + (wasLiked ? -1 : 1)),
    });
    triggerInteractionFx("like");
    void qc.invalidateQueries({ queryKey: ["feed"], refetchType: "none" });
  };

  const badge = isBadgeActive(local.same_count ?? 0, local.total_votes ?? 0);
  const votesHidden = Boolean(local.hide_votes) && !isOwn;
  const mineTag = isOwn ? "MyThing." : null;
  const typeTag = local.thing_type ? (
    <span className="rounded-full bg-accent/20 px-2 py-0.5 text-[11px] font-medium uppercase tracking-widest text-accent">
      {local.thing_type === "confession" ? "Confession" : "Question"}
    </span>
  ) : null;
  const titleSize = featured ? "text-2xl sm:text-3xl" : "text-xl";
  const isMyOwnAuthor = local.author && profile && local.author.username === profile.username;
  const isPremiumThing = local.author?.plan === "premium";
  const isBoostActive = Boolean(
    local.boosted_until && new Date(local.boosted_until).getTime() > Date.now(),
  );
  if (local.deleted_at) return null;

  return (
    <article
      className={cn(
        "thing-card relative flex flex-col gap-4 rounded-2xl border border-border bg-card p-5",
        featured && "thing-card--featured",
        featured && "border-accent/40 bg-gradient-to-b from-card to-card/60",
        isPremiumThing &&
          "border-[color:var(--rare)]/80 shadow-[0_0_24px_color-mix(in_srgb,var(--rare)_16%,transparent)]",
      )}
    >
      {isPremiumThing && (
        <span
          aria-label="PremiumThing."
          className="premium-thing-star absolute left-3 top-3 grid h-5 w-5 place-items-center rounded-full border border-accent/30 bg-accent/10 text-accent"
        >
          <Sparkles className="h-3 w-3" strokeWidth={1.8} />
        </span>
      )}
      <header className={cn("flex items-start justify-between gap-3", isPremiumThing && "pl-5")}>
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          {local.is_anonymous || !local.author ? (
            <div className="flex items-center gap-2">
              <div className="grid h-7 w-7 place-items-center rounded-full border border-border bg-background/60 text-xs text-muted-foreground">
                ?
              </div>
              <span className="text-xs text-muted-foreground">anonymous</span>
            </div>
          ) : isMyOwnAuthor ? (
            <Link
              to="/me"
              className="flex min-w-0 items-center gap-2 hover:opacity-80"
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className={`grid h-7 w-7 place-items-center rounded-full border border-border bg-background/60 text-sm ${local.author.plan === "premium" ? "premium-ring" : ""}`}
              >
                <ProfileGlyph
                  value={local.author.emoji}
                  photoUrl={local.author.avatar_url}
                  photoClassName="h-full w-full"
                  className="h-3.5 w-3.5"
                />
              </div>
              <span className="truncate text-xs text-foreground">@{local.author.username}</span>
            </Link>
          ) : (
            <Link
              to="/u/$username"
              params={{ username: local.author.username }}
              className="flex min-w-0 items-center gap-2 hover:opacity-80"
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className={`grid h-7 w-7 place-items-center rounded-full border border-border bg-background/60 text-sm ${local.author.plan === "premium" ? "premium-ring" : ""}`}
              >
                <ProfileGlyph
                  value={local.author.emoji}
                  photoUrl={local.author.avatar_url}
                  photoClassName="h-full w-full"
                  className="h-3.5 w-3.5"
                />
              </div>
              <span className="truncate text-xs text-foreground">@{local.author.username}</span>
            </Link>
          )}
          {!mineTag && typeTag}
          {isBoostActive && (
            <span className="flex items-center gap-1 rounded-full bg-accent/15 px-2 py-0.5 text-[11px] uppercase tracking-widest text-accent">
              <Sparkles className="h-3 w-3" /> Featured
            </span>
          )}
          {isPinned && !local.is_anonymous && (
            <span className="flex items-center gap-1 rounded-full border border-accent/40 px-2 py-0.5 text-[11px] uppercase tracking-widest text-accent">
              <Pin className="h-3 w-3" /> Pinned
            </span>
          )}
          {mineTag && (
            <span className="rounded-full bg-accent/20 px-2 py-0.5 text-[11px] font-medium uppercase tracking-widest text-accent">
              {mineTag}
            </span>
          )}
          {mineTag && typeTag}
          {local.is_rare_thing && (
            <span className="rounded-full bg-[oklch(var(--rare)/0.18)] px-2 py-0.5 text-[11px] uppercase tracking-widest text-[color:var(--rare)]">
              ✦ Rare
            </span>
          )}
          {(local.tags ?? []).map((t) => (
            <span
              key={t}
              className="rounded-full border border-border bg-background/60 px-2 py-0.5 text-[11px] uppercase tracking-widest text-muted-foreground"
            >
              {t}
            </span>
          ))}
        </div>
        <div ref={menuRef} className="relative">
          <button
            aria-label="More"
            className="pressable rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            onClick={(e) => {
              e.stopPropagation();
              setMenuOpen((o) => !o);
            }}
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
          <div
            ref={menuPanelRef}
            aria-hidden={!menuOpen}
            inert={!menuOpen}
            style={menuPlacementStyle(menuPlacement)}
            className={`absolute right-0 top-7 z-20 w-60 max-w-[calc(100vw-1rem)] overflow-y-auto overscroll-contain rounded-2xl border border-border bg-popover p-1 shadow-2xl transition-[opacity,transform,visibility] duration-200 ease-out motion-reduce:transition-none ${
              menuPlacement.side === "top" ? "origin-bottom-right" : "origin-top-right"
            } ${
              menuOpen
                ? "visible translate-y-0 scale-100 opacity-100 delay-0"
                : `invisible ${menuPlacement.side === "top" ? "translate-y-1" : "-translate-y-1"} scale-[0.98] opacity-0 delay-200`
            }`}
          >
            {interestMode ? (
              <InterestPicker
                kind={interestMode}
                post={{
                  type: "thing",
                  id: local.id,
                  userId: local.user_id,
                  isAnonymous: Boolean(local.is_anonymous),
                  username: local.author?.username,
                  tags: local.tags,
                }}
                onBack={() => setInterestMode(null)}
                onDone={() => setMenuOpen(false)}
              />
            ) : !editOpen ? (
              <>
                <button
                  type="button"
                  onClick={openShare}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm text-foreground hover:bg-secondary"
                >
                  <Share2 className="h-4 w-4" /> Share
                </button>
                {isOwn ? (
                  <button
                    type="button"
                    onClick={() => setEditOpen(true)}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm text-foreground hover:bg-secondary"
                  >
                    <Pencil className="h-4 w-4" /> Edit
                  </button>
                ) : (
                  <>
                    {showInterestControls && (
                      <div className="mt-1 border-t border-border pt-1">
                        <button
                          type="button"
                          onClick={() => setInterestMode("interested")}
                          className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm text-foreground hover:bg-secondary"
                        >
                          <ThumbsUp className="h-4 w-4" /> Interested
                        </button>
                        <button
                          type="button"
                          onClick={() => setInterestMode("not_interested")}
                          className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm text-foreground hover:bg-secondary"
                        >
                          <ThumbsDown className="h-4 w-4" /> Not interested
                        </button>
                      </div>
                    )}
                    <div className="mt-1 border-t border-border pt-1">
                      <p className="px-3 py-1.5 text-[11px] uppercase tracking-widest text-muted-foreground">
                        Report
                      </p>
                      {[
                        { k: "harmful", l: "Harmful / violence" },
                        { k: "spam", l: "Spam" },
                        { k: "hate", l: "Hate speech" },
                        { k: "sexual", l: "Sexual content" },
                        { k: "self-harm risk", l: "Self-harm risk" },
                        { k: "other", l: "Other" },
                      ].map((r) => (
                        <button
                          key={r.k}
                          type="button"
                          className="block w-full rounded-xl px-3 py-2 text-left text-sm text-foreground hover:bg-secondary"
                          onClick={() => void handleReport(r.k)}
                        >
                          {r.l}
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-[11px] uppercase tracking-widest text-muted-foreground hover:bg-secondary"
                >
                  <ChevronLeft className="h-3.5 w-3.5" /> Edit Thing
                </button>
                <button
                  type="button"
                  disabled={ownerActionBusy || Boolean(local.is_anonymous)}
                  onClick={() => void togglePin()}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm text-foreground hover:bg-secondary disabled:opacity-50"
                >
                  {isPinned ? (
                    <>
                      <PinOff className="h-4 w-4" /> Unpin from profile
                    </>
                  ) : (
                    <>
                      <Pin className="h-4 w-4" />
                      <span className="min-w-0">
                        Pin to profile
                        {local.is_anonymous && (
                          <span className="block text-[11px] text-muted-foreground">
                            Make it public first
                          </span>
                        )}
                      </span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={ownerActionBusy}
                  onClick={() => void ownerUpdate({ is_anonymous: !local.is_anonymous })}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm text-foreground hover:bg-secondary disabled:opacity-50"
                >
                  {local.is_anonymous ? (
                    <>
                      <Eye className="h-4 w-4" /> Make public
                    </>
                  ) : (
                    <>
                      <EyeOff className="h-4 w-4" /> Make anonymous
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={ownerActionBusy}
                  onClick={() => void ownerUpdate({ comments_closed: !local.comments_closed })}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm text-foreground hover:bg-secondary disabled:opacity-50"
                >
                  {local.comments_closed ? (
                    <>
                      <MessageSquare className="h-4 w-4" /> Open comments
                    </>
                  ) : (
                    <>
                      <MessageSquareOff className="h-4 w-4" /> Close comments
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={ownerActionBusy}
                  onClick={() => void ownerUpdate({ hide_likes: !local.hide_likes })}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm text-foreground hover:bg-secondary disabled:opacity-50"
                >
                  {local.hide_likes ? (
                    <>
                      <Heart className="h-4 w-4" /> Show like count
                    </>
                  ) : (
                    <>
                      <HeartOff className="h-4 w-4" /> Hide like count
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={ownerActionBusy}
                  onClick={() => void ownerUpdate({ hide_votes: !local.hide_votes })}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm text-foreground hover:bg-secondary disabled:opacity-50"
                >
                  {local.hide_votes ? (
                    <>
                      <BarChart3 className="h-4 w-4" /> Show vote counts
                    </>
                  ) : (
                    <>
                      <BarChart3 className="h-4 w-4" /> Hide vote counts
                    </>
                  )}
                </button>
                <div className="mt-1 border-t border-border px-3 pb-2 pt-2">
                  <p className="pb-2 text-[11px] uppercase tracking-widest text-muted-foreground">
                    Who can see this
                  </p>
                  <div role="radiogroup" aria-label="Who can see this" className="-mx-3">
                    {VISIBILITY_OPTIONS.map(({ value, label, Icon }) => {
                      const selected = visibilityOption(local.visibility).value === value;
                      return (
                        <button
                          key={value}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          disabled={ownerActionBusy}
                          onClick={() => {
                            if (!selected) void ownerUpdate({ visibility: value });
                          }}
                          className={cn(
                            "flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm hover:bg-secondary disabled:opacity-50",
                            selected ? "text-foreground" : "text-muted-foreground",
                          )}
                        >
                          <Icon className="h-4 w-4" />
                          <span className="flex-1">{label}</span>
                          {selected && <Check className="h-4 w-4 text-accent" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="mt-1 border-t border-border px-3 pb-2 pt-2">
                  <p className="pb-2 text-[11px] uppercase tracking-widest text-muted-foreground">
                    Who can comment
                  </p>
                  <div role="radiogroup" aria-label="Who can comment" className="-mx-3">
                    {COMMENT_OPTIONS.map(({ value, label, Icon }) => {
                      const selected = commentAudience === value;
                      return (
                        <button
                          key={value}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          disabled={ownerActionBusy}
                          onClick={() => {
                            if (!selected) void ownerUpdate({ comment_audience: value });
                          }}
                          className={cn(
                            "flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm hover:bg-secondary disabled:opacity-50",
                            selected ? "text-foreground" : "text-muted-foreground",
                          )}
                        >
                          <Icon className="h-4 w-4" />
                          <span className="flex-1">{label}</span>
                          {selected && <Check className="h-4 w-4 text-accent" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="mt-1 border-t border-border pt-1">
                  <p className="px-3 py-1.5 text-[11px] uppercase tracking-widest text-muted-foreground">
                    Boost MyThing. ·{" "}
                    {isPremium || labThingActive
                      ? "LabThing. free"
                      : `${credits} credits available`}
                  </p>
                  {([6, 24, 72] as const).map((hours) => (
                    <button
                      key={hours}
                      type="button"
                      disabled={ownerActionBusy}
                      onClick={() => void boostOwnThing(hours)}
                      className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm text-foreground disabled:cursor-not-allowed disabled:opacity-50 ${canBoost ? "hover:bg-secondary" : "opacity-45"}`}
                    >
                      <Rocket className="h-4 w-4" /> Under newest ·{" "}
                      {hours === 72 ? "3 days" : `${hours} hours`} ·{" "}
                      {boostCost(hours) === 0 ? "free" : `${boostCost(hours)} credits`}
                    </button>
                  ))}
                </div>
                <div className="mt-1 border-t border-border pt-1">
                  <button
                    type="button"
                    disabled={ownerActionBusy}
                    onClick={() => void removeOwnThing()}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm text-destructive hover:bg-destructive/10 disabled:opacity-50"
                  >
                    <Trash2 className="h-4 w-4" /> Delete thing
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      <Link to="/thing/$id" params={{ id: local.id }} className="block">
        <h3 className={cn("thing-title font-serif italic leading-snug text-foreground", titleSize)}>
          {renderWithMentions(local.simplified_text, validMentions)}
        </h3>
      </Link>

      <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
        <span className="min-w-0 truncate">
          {votesHidden
            ? "votes hidden"
            : local.total_votes !== null && local.total_votes > 0
              ? isOwn || userVote
                ? `Similarity: ${Math.round(local.similarity_score ?? 0)}%${
                    votesHidden ? "" : ` (${local.same_count}/${local.total_votes})`
                  }`
                : `${local.total_votes} ${local.total_votes === 1 ? "vote" : "votes"}`
              : "no votes yet"}
          {" · "}
          {relativeTime(local.created_at)}
        </span>
        <div className="flex shrink-0 items-center gap-3">
          <button
            onClick={handleLike}
            disabled={likeBusy}
            className={cn(
              "pressable like-action flex items-center gap-1 hover:text-foreground disabled:opacity-50",
              interactionFx === "like" && "like-action-success",
            )}
            aria-label={local.liked_by_me ? "Unlike Thing" : "Like Thing"}
            aria-pressed={Boolean(local.liked_by_me)}
          >
            <Heart
              className={`h-3.5 w-3.5 ${local.liked_by_me ? "fill-current text-accent" : ""}`}
            />
            {(isOwn || !local.hide_likes) && formatCount(local.like_count ?? 0)}
          </button>
          {!local.comments_closed && (
            <Link
              to="/thing/$id"
              params={{ id: local.id }}
              className="flex items-center gap-1 hover:text-foreground"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              {formatCount(local.comment_count)}
            </Link>
          )}
          <button
            type="button"
            onClick={() => {
              if (!user) {
                navigate({ to: "/auth", search: authSearchFor(`/thing/${local.id}`) });
                return;
              }
              void savedState.toggle();
            }}
            disabled={savedState.busy}
            className="pressable flex items-center hover:text-foreground disabled:opacity-50"
            aria-label={savedState.saved ? "Remove FavoriteCard" : "Save as FavoriteCard"}
            aria-pressed={savedState.saved}
            title={savedState.saved ? "FavoriteCard" : "Save as FavoriteCard"}
          >
            <Bookmark
              className={`h-3.5 w-3.5 ${savedState.saved ? "fill-current text-accent" : ""}`}
            />
          </button>
        </div>
      </div>

      {/* Vote bar / buttons */}
      {isOwn ? (
        <OwnerSimilarity local={local} badge={badge} />
      ) : votesHidden && userVote ? (
        <SimilarityBar local={local} userVote={userVote} hideCounts />
      ) : local.total_votes !== null && local.total_votes > 0 && userVote ? (
        <SimilarityBar local={local} userVote={userVote} hideCounts={votesHidden} />
      ) : (
        <>
          {(unconfirmedVote || verifyingVote) && (
            <p
              role="status"
              className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs leading-5 text-muted-foreground"
            >
              {verifyingVote ? (
                "Checking whether your vote went through…"
              ) : (
                <>
                  <span>Connection lost. Your vote isn't confirmed yet.</span>
                  <button
                    type="button"
                    onClick={() => unconfirmedVote && handleVote(unconfirmedVote)}
                    className="rounded-full border border-border px-2.5 py-1 text-foreground hover:border-accent"
                  >
                    Retry {unconfirmedVote === "same" ? "Same" : "Nah"}
                  </button>
                  <span>It won't count twice.</span>
                </>
              )}
            </p>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button
              disabled={m.isPending || verifyingVote}
              onClick={() => handleVote("same")}
              className={cn(
                "pressable vote-action same-action rounded-xl border border-border bg-[color:var(--same)]/12 px-4 py-3 text-sm font-medium text-[color:var(--same)] transition-all hover:bg-[color:var(--same)]/20 disabled:opacity-50",
                interactionFx === "same" && "same-action-success",
              )}
            >
              Same
            </button>
            <button
              disabled={m.isPending || verifyingVote}
              onClick={() => handleVote("nah")}
              className={cn(
                "pressable vote-action nah-action rounded-xl border border-border bg-[color:var(--nah)] px-4 py-3 text-sm font-medium text-[color:var(--nah-foreground)] transition-all hover:bg-[color:var(--nah)]/80 disabled:opacity-50",
                interactionFx === "nah" && "nah-action-success",
              )}
            >
              Nah
            </button>
          </div>
        </>
      )}
      {shareOpen && (
        <MyThingShareModal
          thing={local}
          onClose={() => setShareOpen(false)}
          onStyleSaved={(share_palette, share_font) =>
            setLocal((current) => ({ ...current, share_palette, share_font }))
          }
        />
      )}
      {reportOtherOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-border bg-card p-6 text-foreground shadow-2xl">
            <h2 className="font-serif text-2xl font-normal">Report this Thing</h2>
            <p className="mt-3 text-sm leading-5 text-muted-foreground">
              Tell us what feels wrong. Your report will be reviewed by the SameThing team.
            </p>
            <textarea
              autoFocus
              value={reportOtherReason}
              onChange={(event) => setReportOtherReason(event.target.value)}
              rows={4}
              maxLength={60}
              placeholder="Reason for reporting…"
              className="mt-4 w-full rounded-2xl border border-border bg-background px-3 py-3 text-sm leading-5 outline-none focus:border-accent"
            />
            <div className="mt-4 flex justify-start gap-2">
              <button
                type="button"
                disabled={reportBusy || !reportOtherReason.trim()}
                onClick={() => void submitOtherReport()}
                className="rounded-full bg-accent px-4 py-2.5 text-sm text-accent-foreground disabled:opacity-50"
              >
                {reportBusy ? "Reporting…" : "Submit report"}
              </button>
              <button
                type="button"
                disabled={reportBusy}
                onClick={() => setReportOtherOpen(false)}
                className="rounded-full border border-border px-4 py-2.5 text-sm text-muted-foreground hover:bg-secondary disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
      {confirmDeleteOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm"
            onClick={() => {
              if (!ownerActionBusy) setConfirmDeleteOpen(false);
            }}
          >
            <div
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="delete-thing-title"
              aria-describedby="delete-thing-desc"
              onClick={(event) => event.stopPropagation()}
              className="w-full max-w-md rounded-3xl border border-border bg-card p-6 text-foreground shadow-2xl"
            >
              <h2 id="delete-thing-title" className="font-serif text-2xl font-normal">
                Remove this Thing?
              </h2>
              <p id="delete-thing-desc" className="mt-3 text-sm leading-5 text-muted-foreground">
                Archive it to hide it from everyone — you can restore it from Settings › My activity
                for {ARCHIVE_RETENTION_DAYS} days. Or delete it permanently.
              </p>
              <div className="mt-5 flex flex-col gap-2">
                <button
                  type="button"
                  autoFocus
                  disabled={ownerActionBusy}
                  onClick={() => void confirmRemoveOwnThing("archive")}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-foreground px-4 py-2.5 text-sm text-background transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  <Archive className="h-4 w-4" /> Archive
                </button>
                <button
                  type="button"
                  disabled={ownerActionBusy}
                  onClick={() => void confirmRemoveOwnThing("permanent")}
                  className="inline-flex items-center justify-center gap-2 rounded-full border border-destructive/40 px-4 py-2.5 text-sm text-destructive transition-colors hover:bg-destructive/10 disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" /> Delete permanently
                </button>
                <button
                  type="button"
                  disabled={ownerActionBusy}
                  onClick={() => setConfirmDeleteOpen(false)}
                  className="rounded-full px-4 py-2 text-sm text-muted-foreground transition-colors hover:bg-secondary disabled:opacity-50"
                >
                  {ownerActionBusy ? "Working…" : "Cancel"}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </article>
  );
}

function SimilarityBar({
  local,
  userVote,
  hideCounts = false,
}: {
  local: ThingCardData;
  userVote: "same" | "nah";
  hideCounts?: boolean;
}) {
  const pct = useMemo(() => Math.round(local.similarity_score ?? 0), [local.similarity_score]);
  if (hideCounts) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-background/40 px-4 py-3 text-center text-xs text-muted-foreground">
        Votes are hidden · You voted: {userVote === "same" ? "Same" : "Nah"}
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <div className="relative h-2.5 overflow-hidden rounded-full bg-[color:var(--nah)]">
        <div
          className="bar-fill absolute inset-y-0 left-0 rounded-full bg-[color:var(--same)]"
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className="flex items-baseline justify-between text-xs">
        <span className="text-muted-foreground">
          {hideCounts
            ? "Counts hidden"
            : `${formatCount(local.same_count ?? 0)} Same · ${formatCount(local.nah_count ?? 0)} Nah`}
        </span>
        <span className="font-serif italic text-accent">
          {pct}% · {similarityLabel(pct, local.total_votes ?? 0)}
        </span>
      </div>
      <p className="text-[11px] uppercase tracking-widest text-muted-foreground">
        You voted: {userVote === "same" ? "Same" : "Nah"}
      </p>
    </div>
  );
}

function OwnerSimilarity({ local, badge }: { local: ThingCardData; badge: boolean }) {
  const pct = Math.round(local.similarity_score ?? 0);
  if (local.total_votes === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-background/40 px-4 py-3 text-center text-xs text-muted-foreground">
        No votes yet — waiting on the world.
      </div>
    );
  }
  if (badge) {
    return (
      <div className="badge-in flex items-center justify-center rounded-xl border border-[color:var(--rare)]/40 bg-[oklch(var(--rare)/0.12)] px-4 py-3 text-center">
        <span className="font-serif text-lg italic text-[color:var(--rare)]">
          You're the only one. 🫵
        </span>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <div className="relative h-2.5 overflow-hidden rounded-full bg-[color:var(--nah)]">
        <div
          className="bar-fill absolute inset-y-0 left-0 rounded-full bg-[color:var(--same)]"
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className="flex items-baseline justify-between text-xs">
        <span className="text-muted-foreground">
          Similarity: {pct}% ({local.same_count ?? 0}/{local.total_votes ?? 0})
        </span>
        <span className="font-serif italic text-accent">
          {similarityLabel(pct, local.total_votes ?? 0)}
        </span>
      </div>
    </div>
  );
}
