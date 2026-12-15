import { describe, expect, it } from "vitest";

import { createBetterAuthOrganizationFixture } from "../../test/fixtures/organizations.fixture";
import { createOrganizationResponseSchema } from "./dto/create-organization.dto";
import { fromBetterAuthOrganization } from "./organizations.adapter";

describe(fromBetterAuthOrganization, () => {
  it("restates an organization the response schema accepts", () => {
    const adapted = fromBetterAuthOrganization(
      createBetterAuthOrganizationFixture()
    );

    expect(createOrganizationResponseSchema.parse(adapted).createdAt).toBe(
      "2026-07-31T10:00:00.000Z"
    );
  });

  it("normalizes the fields Better Auth omits when unset", () => {
    // Better Auth returns `undefined` — not `null` — for an organization
    // created without a logo.
    const adapted = fromBetterAuthOrganization(
      createBetterAuthOrganizationFixture({
        logo: undefined,
        metadata: undefined,
      })
    );

    expect(adapted.logo).toBeNull();
    expect(() => createOrganizationResponseSchema.parse(adapted)).not.toThrow();
  });

  it("does not expose Better Auth metadata", () => {
    const adapted = fromBetterAuthOrganization(
      createBetterAuthOrganizationFixture({ metadata: { tier: "pro" } })
    );

    expect(adapted).not.toHaveProperty("metadata");

    expect(createOrganizationResponseSchema.parse(adapted)).not.toHaveProperty(
      "metadata"
    );
  });
});
