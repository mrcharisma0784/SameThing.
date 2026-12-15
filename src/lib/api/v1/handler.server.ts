import {
  apiCorsHeaders,
  authenticateApiRequest,
  chargeApiCredits,
  creditsExhausted,
  recordApiRequest,
  type ApiKeyContext,
} from "@/lib/api/v1/auth.server";
import { apiError, createRequestId } from "@/lib/api/v1/response";
import { apiCreditCost } from "@/lib/api/api-catalog";
import {
  RESEARCH_API_AVAILABLE,
  RESEARCH_API_DATASET_MESSAGE,
  RESEARCH_API_DATASETS,
  RESEARCH_API_PAUSE_MESSAGE,
} from "@/lib/api/research-availability";

export type ApiHandlerContext = {
  request: Request;
  requestId: string;
  key: ApiKeyContext;
};

type ApiHandlerResult = Response | { response: Response; rowsReturned?: number; cost?: number };

export function apiOptions(request: Request): Response {
  return new Response(null, { status: 204, headers: apiCorsHeaders(request) });
}

export function apiUnavailable(request: Request): Response {
  return apiError(
    503,
    "service_unavailable",
    RESEARCH_API_PAUSE_MESSAGE,
    createRequestId(),
    apiCorsHeaders(request),
  );
}

/**
 * Returns a 503 for a dataset that is switched off, or null when it is open. Checked before
 * authentication, so nothing is charged and no key lookup happens for a closed dataset.
 */
export function datasetUnavailable(
  request: Request,
  dataset: keyof typeof RESEARCH_API_DATASETS,
): Response | null {
  if (RESEARCH_API_DATASETS[dataset]) return null;
  return apiError(
    503,
    "dataset_unavailable",
    RESEARCH_API_DATASET_MESSAGE,
    createRequestId(),
    apiCorsHeaders(request),
  );
}

export async function withApiKey(
  request: Request,
  endpoint: string,
  requiredScope: string,
  handler: (context: ApiHandlerContext) => Promise<ApiHandlerResult>,
): Promise<Response> {
  if (!RESEARCH_API_AVAILABLE) return apiUnavailable(request);

  const requestId = createRequestId();
  const startedAt = performance.now();
  const auth = await authenticateApiRequest(request, requestId, requiredScope);
  if (!auth.ok) {
    await recordApiRequest({
      keyId: auth.keyId ?? null,
      requestId,
      endpoint,
      method: request.method,
      statusCode: auth.response.status,
      startedAt,
    });
    for (const [name, value] of Object.entries(apiCorsHeaders(request)))
      auth.response.headers.set(name, value);
    return auth.response;
  }

  let result: ApiHandlerResult;
  try {
    result = await handler({ request, requestId, key: auth.key });
  } catch (error) {
    console.error(`Research API ${endpoint} failed`, error);
    result = apiError(500, "internal_error", "The API could not complete the request.", requestId);
  }

  let response = result instanceof Response ? result : result.response;
  // Only successful reads are charged; data is withheld when the balance cannot cover it.
  if (response.ok) {
    const cost =
      result instanceof Response
        ? apiCreditCost(0)
        : apiCreditCost(result.rowsReturned ?? 0, result.cost);
    if (await chargeApiCredits(auth.key.user_id, cost, requestId)) {
      response.headers.set("X-API-Credits-Used", String(cost));
    } else {
      response = creditsExhausted(requestId);
    }
  }
  response.headers.set("X-Request-Id", requestId);
  for (const [name, value] of Object.entries(apiCorsHeaders(request)))
    response.headers.set(name, value);
  await recordApiRequest({
    keyId: auth.key.id,
    requestId,
    endpoint,
    method: request.method,
    statusCode: response.status,
    rowsReturned: result instanceof Response ? 0 : result.rowsReturned,
    startedAt,
  });
  return response;
}
