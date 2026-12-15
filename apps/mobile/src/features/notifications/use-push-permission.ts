import { useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

import { logger } from "@/lib/logger";

import { readPushPermission } from "./push-notifications";
import type { PushPermission } from "./push-registration-plan";

/**
 * Whether this phone lets the app notify, re-read whenever the app returns
 * (the driver changes it in Settings) and on demand after the in-app prompt.
 * Null until first read.
 */
export function usePushPermission() {
  const [permission, setPermission] = useState<PushPermission | null>(null);
  const refreshRef = useRef<(() => Promise<void>) | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function refresh() {
      try {
        const status = await readPushPermission();

        if (!cancelled) {
          setPermission(status);
        }
      } catch (error) {
        // The row keeps its last known state; the next return re-reads it.
        logger.warn("Could not read notification permission", error);
      }
    }

    refreshRef.current = refresh;
    void refresh();

    const subscription = AppState.addEventListener("change", (appState) => {
      if (appState === "active") {
        void refresh();
      }
    });

    return () => {
      cancelled = true;
      subscription.remove();
    };
  }, []);

  return {
    permission,
    refresh: async () => {
      await refreshRef.current?.();
    },
  };
}
