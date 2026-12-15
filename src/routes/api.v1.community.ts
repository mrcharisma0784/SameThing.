import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { apiOptions, withApiKey } from "@/lib/api/v1/handler.server";
import { apiError, apiResponse } from "@/lib/api/v1/response";

/** Anonymous totals only. The database function suppresses small groups. */
export const Route = createFileRoute("/api/v1/community")({
  server: {
    handlers: {
      OPTIONS: ({ request }) => apiOptions(request),
      GET: ({ request }) =>
        withApiKey(request, "/api/v1/community", "aggregates:read", async ({ requestId }) => {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const { data, error } = await (supabaseAdmin as any).rpc("api_community_stats");
          if (error || !data) {
            console.error("research api community", error);
            return {
              response: apiError(
                500,
                "query_failed",
                "The community statistics could not be read.",
                requestId,
              ),
              rowsReturned: 0,
            };
          }
          return { response: apiResponse(data, requestId), rowsReturned: 1, cost: 5 };
        }),
    },
  },
});
