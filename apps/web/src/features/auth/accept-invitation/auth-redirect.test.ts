import { describe, expect, it } from "vitest";

import { getInvitationRedirect } from "./auth-redirect";

describe(getInvitationRedirect, () => {
  it("turns the invitation return URL into a typed route destination", () => {
    expect(
      getInvitationRedirect(
        "/accept-invitation?invitationId=c36cc526-6f11-431f-b048-0e3e49afa044"
      )
    ).toStrictEqual({
      search: {
        invitationId: "c36cc526-6f11-431f-b048-0e3e49afa044",
      },
      to: "/accept-invitation",
    });
  });

  it("rejects external return URLs", () => {
    expect(
      getInvitationRedirect("https://malicious.example/steal-session")
    ).toBeUndefined();
  });
});
