import { useEffect } from "react";
import { useRouter } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";
import { peekPostAuthPath, takePostAuthPath } from "@/lib/auth-redirect";

/**
 * Finishes the trip for sign-in methods that leave the app (Google, email confirmation):
 * if the provider sends the person back to the home page, bring them to the
 * Thing or Quote they were looking at instead.
 */
export function PostAuthRedirect() {
  const { user, profile, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading || !user || !profile) return;
    if (!peekPostAuthPath()) return;
    const target = takePostAuthPath();
    if (!target) return;
    const current = window.location.pathname;
    if (current === target) return;
    if (current === "/" || current === "/auth") router.history.replace(target);
  }, [loading, user, profile, router]);

  return null;
}
