export type PushPermission = "granted" | "denied" | "undetermined";

export type PushRegistrationPlan =
  | { action: "register"; projectId: string }
  | { action: "skip"; reason: "web" | "no_permission" | "no_project" };

/**
 * Whether this phone can register for pushes now. Push needs the system
 * permission and the EAS project id that Expo push tokens are issued for;
 * without either the app works the same, only without pushes.
 */
export function pushRegistrationPlan({
  platform,
  permission,
  projectId,
}: {
  platform: string;
  permission: PushPermission;
  projectId: string | undefined;
}): PushRegistrationPlan {
  if (platform === "web") {
    return { action: "skip", reason: "web" };
  }

  if (permission !== "granted") {
    return { action: "skip", reason: "no_permission" };
  }

  if (!projectId) {
    return { action: "skip", reason: "no_project" };
  }

  return { action: "register", projectId };
}
