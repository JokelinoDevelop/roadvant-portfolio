import { describe, expect, it } from "vitest";

import {
  inviteMemberFormOptions,
  inviteMemberSchema,
} from "./invite-member-form.options";

const grants = { customerAccess: "all", teamIds: [] } as const;

describe("team invitation validation", () => {
  it("rejects an invalid email address", () => {
    expect(
      inviteMemberSchema.safeParse({
        email: "not-an-email",
        role: "broker",
        ...grants,
      }).success
    ).toBeFalsy();
  });

  it("requires a role to be chosen", () => {
    expect(
      inviteMemberSchema.safeParse({
        email: "alex@northstar.dev",
        role: "",
        ...grants,
      }).success
    ).toBeFalsy();
  });

  it("normalizes the email and keeps the chosen role", () => {
    expect(
      inviteMemberSchema.parse({
        email: "  Alex@Northstar.dev  ",
        role: "dispatcher",
        ...grants,
      })
    ).toStrictEqual({
      email: "alex@northstar.dev",
      role: "dispatcher",
      ...grants,
    });
  });

  it("starts new invitees at Team customers only when the organization uses teams", () => {
    expect(inviteMemberFormOptions(true).defaultValues?.customerAccess).toBe(
      "teams"
    );

    expect(inviteMemberFormOptions(false).defaultValues?.customerAccess).toBe(
      "all"
    );
  });
});
