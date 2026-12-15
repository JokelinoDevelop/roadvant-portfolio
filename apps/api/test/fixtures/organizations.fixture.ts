import { BetterAuthOrganization } from "@/auth/auth.config";

export function createBetterAuthOrganizationFixture(
  overrides: Partial<BetterAuthOrganization> = {}
): BetterAuthOrganization {
  return {
    createdAt: new Date("2026-07-31T10:00:00.000Z"),
    id: "6f1c1f3a-6c0b-4a1e-9a1a-6c0b4a1e9a1a",
    logo: null,
    members: [],
    metadata: null,
    name: "Acme Logistics",
    slug: "acme-logistics",
    ...overrides,
  };
}
