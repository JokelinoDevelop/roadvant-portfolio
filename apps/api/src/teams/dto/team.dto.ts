import { ORGANIZATION_ROLES } from "@roadvant/shared/organization-permissions";
import {
  CUSTOMER_ACCESS_LEVELS,
  MAX_TEAM_NAME_LENGTH,
} from "@roadvant/shared/teams";
import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";

import { teamSummarySchema } from "../team-summary.schema";

const teamNameSchema = z.string().trim().min(1).max(MAX_TEAM_NAME_LENGTH);

export const createTeamSchema = z.strictObject({ name: teamNameSchema });

export class CreateTeamDto extends createZodDto(createTeamSchema) {}

export type CreateTeamInput = z.infer<typeof createTeamSchema>;

export const renameTeamSchema = z.strictObject({ name: teamNameSchema });

export class RenameTeamDto extends createZodDto(renameTeamSchema) {}

export type RenameTeamInput = z.infer<typeof renameTeamSchema>;

const teamResponseSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});

export class TeamResponseDto extends createZodDto(teamResponseSchema) {}

export type TeamResponseInput = z.input<typeof teamResponseSchema>;

const teamListResponseSchema = z.object({
  data: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      memberCount: z.number().int(),
      /** Only customers the viewer can see. */
      customerCount: z.number().int(),
    })
  ),
});

export class TeamListResponseDto extends createZodDto(teamListResponseSchema) {}

export type TeamListResponseInput = z.input<typeof teamListResponseSchema>;

const teamDetailResponseSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
  members: z.array(
    z.object({
      userId: z.uuid(),
      name: z.string(),
      email: z.string(),
      image: z.string().nullable(),
      role: z.enum(ORGANIZATION_ROLES),
      /** Owners and managers report `all`. */
      customerAccess: z.enum(CUSTOMER_ACCESS_LEVELS),
      /** When they last used Roadvant; null before their first sign-in. */
      lastActiveAt: isoDateTimeSchema.nullable(),
    })
  ),
});

export class TeamDetailResponseDto extends createZodDto(
  teamDetailResponseSchema
) {}

export type TeamDetailResponseInput = z.input<typeof teamDetailResponseSchema>;

const teamCustomersResponseSchema = z.object({
  /** Active customers on the team that the viewer can see, by name. */
  data: z.array(
    z.object({
      id: z.uuid(),
      name: z.string(),
      /** Loads awaiting a driver or under way. */
      openLoadCount: z.number().int(),
      /** Every team the customer is on, this one included. */
      teams: z.array(teamSummarySchema),
    })
  ),
});

export class TeamCustomersResponseDto extends createZodDto(
  teamCustomersResponseSchema
) {}

export type TeamCustomersResponseInput = z.input<
  typeof teamCustomersResponseSchema
>;
