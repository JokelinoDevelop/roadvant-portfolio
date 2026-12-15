import { CUSTOMER_ACCESS_LEVELS } from "@roadvant/shared/teams";
import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { INVITATION_ROLES } from "@/auth/organization.permissions";

import { actionableOrganizationInvitationSchema } from "./actionable-organization-invitation.dto";

export const createOrganizationInvitationBodySchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email("Enter a valid email address")),
  /** Required: an invitation never falls back to a default role, and is never for an owner. */
  role: z.enum(INVITATION_ROLES),
  /**
   * Which customers the person sees once they join. Defaults to Team
   * customers when the organization has teams, All customers when it has
   * none. Ignored for managers, who see every customer.
   */
  customerAccess: z.enum(CUSTOMER_ACCESS_LEVELS).optional(),
  /** Teams the person joins on acceptance. */
  teamIds: z.array(z.uuid()).max(50).optional(),
});

export class CreateOrganizationInvitationDto extends createZodDto(
  createOrganizationInvitationBodySchema
) {}

export type ICreateOrganizationInvitationBody = z.infer<
  typeof createOrganizationInvitationBodySchema
>;

export const createOrganizationInvitationResponseSchema =
  actionableOrganizationInvitationSchema;

export class CreateOrganizationInvitationResponseDto extends createZodDto(
  createOrganizationInvitationResponseSchema
) {}

export type ICreateOrganizationInvitationResponseInput = z.input<
  typeof createOrganizationInvitationResponseSchema
>;
