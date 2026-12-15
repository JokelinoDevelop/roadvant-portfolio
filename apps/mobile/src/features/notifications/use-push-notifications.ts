import { useQueryClient } from "@tanstack/react-query";
import * as Notifications from "expo-notifications";
import { usePathname, useRouter } from "expo-router";
import { useEffect, useRef } from "react";
import { AppState } from "react-native";

import { driverKeys } from "@/features/driver/driver.keys";
import { logger } from "@/lib/logger";

import { notificationTarget, pushDataSchema } from "./notification-routing";
import {
  prepareNotificationChannel,
  setVisiblePath,
} from "./push-notifications";
import { registerThisPhone } from "./push-token";

/**
 * Driver push for the signed-in app: registers this phone (again whenever the
 * app returns, in case permission was granted in Settings), opens the screen
 * a tapped push points at, and refreshes data when a push arrives while the
 * app is open. Mounted once, in the signed-in layout.
 */
export function usePushNotifications(userId: string) {
  useRegisterThisPhone(userId);
  useOpenTappedNotification();
  useRefreshOnPush(userId);
  useVisiblePath();
}

function useRegisterThisPhone(userId: string) {
  useEffect(() => {
    // Signed out, there is nobody to register the phone for.
    if (!userId) {
      return;
    }

    async function register() {
      try {
        await prepareNotificationChannel();
        await registerThisPhone();
      } catch (error) {
        // Pushes are a convenience; the next start or return retries.
        logger.warn("Could not register this phone for notifications", error);
      }
    }

    void register();

    const subscription = AppState.addEventListener("change", (appState) => {
      if (appState === "active") {
        void register();
      }
    });

    return () => subscription.remove();
  }, [userId]);
}

/**
 * Covers a tap that launched the app, one that brought it back, and one
 * while it was open: the last response changes on each, so each opens once.
 */
function useOpenTappedNotification() {
  const router = useRouter();
  const response = Notifications.useLastNotificationResponse();
  const openedId = useRef<string | null>(null);

  useEffect(() => {
    if (!response) {
      return;
    }

    const { identifier, content } = response.notification.request;

    if (openedId.current === identifier) {
      return;
    }

    openedId.current = identifier;
    Notifications.clearLastNotificationResponse();

    const pushData = pushDataSchema.safeParse(content.data);

    if (pushData.success) {
      router.push(notificationTarget(pushData.data).href);
    }
  }, [response, router]);
}

/** A push while the app is open refreshes this driver's lists, detail and chat. */
function useRefreshOnPush(userId: string) {
  const queryClient = useQueryClient();

  useEffect(() => {
    const subscription = Notifications.addNotificationReceivedListener(() => {
      void queryClient.invalidateQueries({ queryKey: driverKeys.all(userId) });
    });

    return () => subscription.remove();
  }, [queryClient, userId]);
}

function useVisiblePath() {
  const pathname = usePathname();

  useEffect(() => {
    setVisiblePath(pathname);

    return () => setVisiblePath(null);
  }, [pathname]);
}
