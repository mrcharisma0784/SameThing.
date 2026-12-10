import { createStart, createMiddleware } from "@tanstack/react-start";

import { renderErrorPage } from "./lib/error-page";
import { describeError, newErrorRef, UserFacingError } from "@/lib/user-errors";
import { attachSupabaseAuth } from "@/integrations/supabase/auth-attacher";
import {
  isMaintenanceExemptPath,
  readMaintenanceStatus,
  renderMaintenancePage,
} from "@/lib/maintenance.server";

const maintenanceFunctionAllowlist = new Set([
  "getMaintenanceStatus",
  "adminStatus",
  "adminAccountLogin",
  "adminLogout",
  "adminGetMaintenanceStatus",
  "adminSetMaintenanceMode",
]);

const maintenanceMiddleware = createMiddleware({ type: "request" }).server(
  async ({ request, pathname, handlerType, serverFnMeta, next }) => {
    if (isMaintenanceExemptPath(pathname)) return next();

    const hasAdminCookie = request.headers.get("cookie")?.includes("st-admin=") ?? false;
    if (hasAdminCookie) {
      try {
        const { getCurrentAdminActor } = await import("@/lib/admin-rbac.server");
        const actor = await getCurrentAdminActor();
        if (
          actor?.permissions.includes("maintenance:write") ||
          actor?.permissions.includes("admin:manage")
        ) {
          return next();
        }
      } catch {
        // An invalid or expired admin cookie must not bypass maintenance mode.
      }
    }

    const status = await readMaintenanceStatus();
    if (!status.enabled) return next();

    if (handlerType === "serverFn") {
      if (serverFnMeta?.name && maintenanceFunctionAllowlist.has(serverFnMeta.name)) {
        return next();
      }
      return new Response(
        JSON.stringify({
          error: "maintenance",
          message: "SameThing. is temporarily in maintenance mode.",
        }),
        {
          status: 503,
          headers: {
            "content-type": "application/json; charset=utf-8",
            "cache-control": "no-store",
          },
        },
      );
    }

    return new Response(renderMaintenancePage(status.note), {
      status: 503,
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
      },
    });
  },
);

// Messages the client parses or that are already written for people; everything else a
// server function throws is replaced by a plain-language message (see user-errors.ts).
const PASS_THROUGH_MESSAGE = /^(Unauthorized|ACCOUNT_SUSPENDED:|ACCOUNT_PAUSED:)/;

const sanitizeServerFnErrors = createMiddleware({ type: "function" }).server(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    // Redirects, not-found and HTTP responses are control flow, not failures.
    if (error instanceof Response) throw error;
    if (error != null && typeof error === "object") {
      const flow = error as Record<string, unknown>;
      if ("statusCode" in flow || "isRedirect" in flow || "isNotFound" in flow || "to" in flow) {
        throw error;
      }
    }
    if (error instanceof UserFacingError) throw error;
    if (error instanceof Error && PASS_THROUGH_MESSAGE.test(error.message)) throw error;
    throw new UserFacingError(describeError(error, "server function").message);
  }
});

const errorMiddleware = createMiddleware().server(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    if (error != null && typeof error === "object" && "statusCode" in error) {
      throw error;
    }
    const ref = newErrorRef();
    console.error(`[${ref}]`, error);
    return new Response(renderErrorPage(ref), {
      status: 500,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
});

export const startInstance = createStart(() => ({
  functionMiddleware: [sanitizeServerFnErrors, attachSupabaseAuth],
  requestMiddleware: [maintenanceMiddleware, errorMiddleware],
}));
