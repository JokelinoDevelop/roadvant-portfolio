import { describe, expect, it } from "vitest";

import { pushRegistrationPlan } from "./push-registration-plan";

describe(pushRegistrationPlan, () => {
  it("registers a phone that allows notifications in an EAS project", () => {
    expect(
      pushRegistrationPlan({
        platform: "ios",
        permission: "granted",
        projectId: "project-1",
      })
    ).toStrictEqual({ action: "register", projectId: "project-1" });
  });

  it.each([
    [
      "the driver has not allowed notifications",
      "android",
      "denied",
      "project-1",
      "no_permission",
    ],
    [
      "the build has no EAS project",
      "android",
      "granted",
      undefined,
      "no_project",
    ],
    ["it runs on the web", "web", "granted", "project-1", "web"],
  ] as const)(
    "skips when %s",
    (_case, platform, permission, projectId, reason) => {
      expect(
        pushRegistrationPlan({ platform, permission, projectId })
      ).toStrictEqual({ action: "skip", reason });
    }
  );
});
