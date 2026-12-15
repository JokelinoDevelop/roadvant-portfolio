import { describe, expect, it } from "vitest";

import { globalRoles } from "./global.permissions";

describe("global permission roles", () => {
  it.each([
    ["admin", { user: ["list"] }, true],
    ["admin", { organization: ["delete"] }, true],
    ["admin", { membership: ["list"] }, true],
    ["superadmin", { user: ["list"] }, true],
    ["superadmin", { organization: ["delete"] }, true],
    ["user", { user: ["list"] }, false],
    ["user", { organization: ["list"] }, false],
  ] as const)("%s authorization for %j is %s", (role, permission, expected) => {
    expect(globalRoles[role].authorize(permission).success).toBe(expected);
  });
});
