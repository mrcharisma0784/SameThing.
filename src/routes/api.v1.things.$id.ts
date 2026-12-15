import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { apiOptions, datasetUnavailable, withApiKey } from "@/lib/api/v1/handler.server";
import { apiError, apiResponse } from "@/lib/api/v1/response";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function projectThing(row: Record<string, unknown>) {
  return {
    id: row.id,
    title: row.title,
    text: row.simplified_text,
    language: row.language,
    tags: row.tags,
    anonymous: Boolean(row.is_anonymous),
    signals: {
      same: row.hide_votes ? null : Number(row.same_count ?? 0),
      nah: row.hide_votes ? null : Number(row.nah_count ?? 0),
      votes: row.hide_votes ? null : Number(row.total_votes ?? 0),
      similarity_percent: row.hide_votes ? null : Number(row.similarity_score ?? 0),
      comments: Number(row.comment_count ?? 0),
      likes: row.hide_likes ? null : Number(row.like_count ?? 0),
      rare: Boolean(row.is_rare_thing),
    },
    created_at: row.created_at,
  };
}

export const Route = createFileRoute("/api/v1/things/$id")({
  server: {
    handlers: {
      OPTIONS: ({ request }) => apiOptions(request),
      GET: ({ request, params }) =>
        datasetUnavailable(request, "things") ??
        withApiKey(request, `/api/v1/things/${params.id}`, "things:read", async ({ requestId }) => {
          if (!UUID_RE.test(params.id)) {
            return {
              response: apiError(
                400,
                "invalid_id",
                "The Thing id must be a valid UUID.",
                requestId,
              ),
              rowsReturned: 0,
            };
          }
          // The generated schema omits the read-only research projection fields.
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const { data, error } = await (supabaseAdmin as any)
            .from("things")
            .select(
              "id, user_id, title, simplified_text, language, tags, is_anonymous, same_count, nah_count, total_votes, similarity_score, comment_count, like_count, hide_likes, hide_votes, is_rare_thing, created_at",
            )
            .eq("id", params.id)
            .eq("hidden", false)
            .eq("visibility", "public")
            .eq("safety_flag", false)
            .is("deleted_at", null)
            .is("moderation_removed_at", null)
            .maybeSingle();
          if (error) {
            console.error("research api thing", error);
            return {
              response: apiError(500, "query_failed", "The Thing could not be read.", requestId),
              rowsReturned: 0,
            };
          }
          if (!data) {
            return {
              response: apiError(404, "not_found", "The Thing was not found.", requestId),
              rowsReturned: 0,
            };
          }
          const { getPausedUserIds } = await import("@/lib/account-lifecycle.server");
          if (data.user_id && (await getPausedUserIds([data.user_id])).has(data.user_id)) {
            return {
              response: apiError(404, "not_found", "The Thing was not found.", requestId),
              rowsReturned: 0,
            };
          }
          return { response: apiResponse(projectThing(data), requestId), rowsReturned: 1 };
        }),
    },
  },
});
