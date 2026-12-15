import { CUSTOMER_ACCESS_LEVELS } from "@roadvant/shared/teams";
import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { teamSummarySchema } from "../team-summary.schema";

const teamAccessResponseSchema = z.object({
  /** Owners and managers report `all`. */
  access: z.enum(CUSTOMER_ACCESS_LEVELS),
  /** True when the viewer sees only their teams' customers. */
  restricted: z.boolean(),
  /** The teams the viewer is on. */
  teams: z.array(teamSummarySchema),
});

export class TeamAccessResponseDto extends createZodDto(
  teamAccessResponseSchema
) {}

export type TeamAccessResponseInput = z.input<typeof teamAccessResponseSchema>;
