import { createFileRoute } from "@tanstack/react-router";
import { apiCorsHeaders } from "@/lib/api/v1/auth.server";
import { apiResponse, createRequestId } from "@/lib/api/v1/response";
import { apiUnavailable } from "@/lib/api/v1/handler.server";
import { RESEARCH_API_AVAILABLE } from "@/lib/api/research-availability";
import { getSiteUrl } from "@/lib/site-url";

const apiCreditsExhausted = {
  description: "The workspace has no API Credits remaining.",
  headers: { "X-API-Credits-Remaining": { schema: { type: "integer" } } },
};

const document = {
  openapi: "3.1.0",
  info: {
    title: "SameThing. Research API",
    version: "1.0.0",
    description:
      "Approved, read-only research access to privacy-safe SameThing. aggregates. Things and Quotes data cannot be retrieved for now; only metadata and anonymous aggregates are served. Apply on the Research API page; approved workspaces receive a scoped key in the API Dashboard and a monthly API Credit allowance for their plan. The first period is free. Metadata costs 1 API Credit, metrics 2 and community 5. API Credits are separate from Same Credits and Premium. Use is governed by the Research API Terms of Use.",
  },
  externalDocs: {
    description: "Research API application, terms and documentation",
    url: getSiteUrl("/research-api"),
  },
  servers: [{ url: getSiteUrl("/api/v1") }],
  security: [{ bearerAuth: [] }],
  components: {
    securitySchemes: {
      bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "SameThing API key" },
    },
    responses: { apiCreditsExhausted },
  },
  paths: {
    "/health": { get: { security: [], responses: { "200": { description: "Service health" } } } },
    "/metadata": {
      get: {
        responses: {
          "200": { description: "Dataset policy and limits" },
          "402": { $ref: "#/components/responses/apiCreditsExhausted" },
        },
      },
    },
    "/community": {
      get: {
        responses: {
          "200": { description: "Anonymous account, gender and age totals (5 API Credits)" },
          "402": { $ref: "#/components/responses/apiCreditsExhausted" },
        },
      },
    },
    "/metrics": {
      get: {
        responses: {
          "200": { description: "Anonymous aggregate metrics" },
          "402": { $ref: "#/components/responses/apiCreditsExhausted" },
        },
      },
    },
  },
} as const;

export const Route = createFileRoute("/api/v1/openapi.json")({
  server: {
    handlers: {
      OPTIONS: ({ request }) =>
        new Response(null, { status: 204, headers: apiCorsHeaders(request) }),
      GET: ({ request }) =>
        RESEARCH_API_AVAILABLE
          ? apiResponse(document, createRequestId(), {
              headers: {
                ...apiCorsHeaders(request),
                "Content-Type": "application/json; charset=utf-8",
              },
            })
          : apiUnavailable(request),
    },
  },
});
