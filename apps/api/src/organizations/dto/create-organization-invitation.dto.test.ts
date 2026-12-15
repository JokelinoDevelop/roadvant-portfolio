import { describe, expect, it } from "vitest";

import { createOrganizationInvitationBodySchema } from "./create-organization-invitation.dto";

describe("invitation body validation", () => {
  it("normalizes email, keeps the role and removes client-controlled organization", () => {
    expect(
      createOrganizationInvitationBodySchema.parse({
        email: "  Alex@Northstar.dev  ",
        organizationId: "attacker-controlled-org",
        role: "dispatcher",
      })
    ).toStrictEqual({ email: "alex@northstar.dev", role: "dispatcher" });
  });

  it("rejects an invalid email", () => {
    expect(() =>
      createOrganizationInvitationBodySchema.parse({
        email: "invalid",
        role: "dispatcher",
      })
    ).toThrow("Enter a valid email address");
  });

  it.each([undefined, "member", "admin"])("rejects the role %s", (role) => {
    expect(() =>
      createOrganizationInvitationBodySchema.parse({
        email: "alex@northstar.dev",
        role,
      })
    ).toThrow("Invalid option");
  });
});
