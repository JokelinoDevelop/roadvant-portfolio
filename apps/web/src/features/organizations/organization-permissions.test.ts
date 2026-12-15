import { describe, expect, it } from "vitest";

import { canManageOrganizationInvitations } from "./organization-permissions";

describe(canManageOrganizationInvitations, () => {
  it.each([
    ["owner", true],
    ["manager", true],
    ["broker", false],
    ["dispatcher", false],
    ["accounting", false],
  ] as const)("returns %s invitation access as %s", (role, expected) => {
    expect(canManageOrganizationInvitations(role)).toBe(expected);
  });
});
