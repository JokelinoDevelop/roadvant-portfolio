import { DriverPushTokens } from "@roadvant/api-client";
import { Platform } from "react-native";

import {
  expoPushToken,
  pushProjectId,
  readPushPermission,
} from "./push-notifications";
import { pushRegistrationPlan } from "./push-registration-plan";

async function currentPlan() {
  return pushRegistrationPlan({
    platform: Platform.OS,
    permission: await readPushPermission(),
    projectId: pushProjectId(),
  });
}

/**
 * Registers this phone for the signed-in user's pushes, or refreshes it.
 * Does nothing without permission or an EAS project. The server ties the
 * token to this session: registering moves it from another account, and
 * signing out deletes it, so the app never has to unregister.
 */
export async function registerThisPhone() {
  const plan = await currentPlan();

  if (plan.action !== "register") {
    return;
  }

  await DriverPushTokens.register({
    body: {
      token: await expoPushToken(plan.projectId),
      platform: Platform.OS === "ios" ? "ios" : "android",
    },
    throwOnError: true,
  });
}
