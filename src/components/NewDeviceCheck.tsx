import { useEffect } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useAuth } from "@/hooks/use-auth";
import { registerDevice } from "@/lib/api/security.functions";

const DEVICE_KEY = "samething:device-key";
const CHECKED_KEY = "samething:device-checked";

function deviceKey(): string | null {
  try {
    let key = window.localStorage.getItem(DEVICE_KEY);
    if (!key) {
      key = crypto.randomUUID().replace(/-/g, "");
      window.localStorage.setItem(DEVICE_KEY, key);
    }
    return key;
  } catch {
    return null;
  }
}

/** Registers this browser after sign-in so a sign-in from a new device sends a security alert. */
export function NewDeviceCheck() {
  const { user } = useAuth();
  const register = useServerFn(registerDevice);

  useEffect(() => {
    if (!user) return;
    const key = deviceKey();
    if (!key) return;
    const checkedFor = `${CHECKED_KEY}:${user.id}`;
    try {
      if (window.sessionStorage.getItem(checkedFor)) return;
      window.sessionStorage.setItem(checkedFor, "1");
    } catch {
      // No session storage: still check once per page load.
    }
    void register({ data: { device_key: key, user_agent: navigator.userAgent } }).catch(() => {});
  }, [user, register]);

  return null;
}
