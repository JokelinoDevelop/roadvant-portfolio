import * as Notifications from "expo-notifications";

import { authClient } from "@/lib/auth-client";

import { checkInPromptStore } from "../tracking/storage/tracking-database";
import type { CheckInReminderDeps } from "./check-in-reminder";

/** The app's real dependencies for the background check-in reminder. */
export async function checkInReminderDeps(): Promise<CheckInReminderDeps> {
  const prompts = await checkInPromptStore();

  return {
    now: () => Date.now(),
    pendingPrompt: () => prompts.pending(),
    savePrompt: (prompt) => prompts.remember(prompt),
    forgetPrompt: () => prompts.forget(),
    currentAccountId: () =>
      authClient.$store.atoms.session.get().data?.user.id ?? null,
    // Lock-screen safe like the push: the load is named on the delivery screen.
    notify: async ({ requestId }) => {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: "Check-in requested",
          body: "You've stopped. Tap to check in.",
          data: { kind: "driver_check_in_requested", requestId },
        },
        trigger: null,
      });
    },
  };
}
