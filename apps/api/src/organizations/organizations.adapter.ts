import type { BetterAuthOrganization } from "@/auth/auth.config";

import type { ICreateOrganizationResponseInput } from "./dto/create-organization.dto";

/**
 * Better Auth's view of an organization, restated as the row this API owns.
 *
 * This is an anti-corruption layer, not a serialization step: the response
 * schema already handles dates and field exposure, so the only translation
 * left is the one nothing else can do — reconciling what a third party hands
 * back with what our own table holds. Raw Better Auth `metadata` is internal
 * and never exposed.
 */
export function fromBetterAuthOrganization(
  organization: BetterAuthOrganization
): ICreateOrganizationResponseInput {
  return {
    createdAt: organization.createdAt,
    id: organization.id,
    // Better Auth omits this entirely when unset; the column is nullable.
    logo: organization.logo ?? null,
    name: organization.name,
    slug: organization.slug,
  };
}
