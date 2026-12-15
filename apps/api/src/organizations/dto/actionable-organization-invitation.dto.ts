import { CUSTOMER_ACCESS_LEVELS } from "@roadvant/shared/teams";
import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { ORGANIZATION_ROLES } from "@/auth/organization.permissions";
import { isoDateTimeSchema } from "@/common/schemas/date.schema";
import { teamSummarySchema } from "@/teams/team-summary.schema";

export const actionableOrganizationInvitationSchema = z.object({
  id: z.uuid(),
  organizationId: z.uuid(),
  email: z.email(),
  role: z.enum(ORGANIZATION_ROLES),
  status: z.literal("pending"),
  expiresAt: isoDateTimeSchema,
  createdAt: isoDateTimeSchema,
  inviterId: z.uuid(),
  /** Granted on acceptance; null for manager invitations. */
  customerAccess: z.enum(CUSTOMER_ACCESS_LEVELS).nullable(),
  /** Teams the person joins on acceptance. */
  teams: z.array(teamSummarySchema),
});

export class ActionableOrganizationInvitationResponseDto extends createZodDto(
  actionableOrganizationInvitationSchema
) {}

export const listOrganizationInvitationsResponseSchema = z.array(
  actionableOrganizationInvitationSchema
);

export class ListOrganizationInvitationsResponseDto extends createZodDto(
  listOrganizationInvitationsResponseSchema
) {}

export type IActionableOrganizationInvitationInput = z.input<
  typeof actionableOrganizationInvitationSchema
>;
