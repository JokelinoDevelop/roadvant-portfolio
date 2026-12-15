import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { isoDateTimeSchema } from "@/common/schemas/date.schema";

import { teamActivityDetailsSchema } from "../activity/team-activity.schema";

const TEAM_ACTIVITY_PAGE_MAX = 50;

const TEAM_ACTIVITY_PAGE_DEFAULT = 20;

/**
 * Keyset position: the oldest returned event. The database compares its
 * stored `(occurred_at, id)`, so the cursor never carries a rounded time.
 */
const teamActivityCursorSchema = z.object({ id: z.uuid() });

export type TeamActivityCursor = z.infer<typeof teamActivityCursorSchema>;

export function encodeTeamActivityCursor(cursor: TeamActivityCursor) {
  return Buffer.from(JSON.stringify(cursor)).toString("base64url");
}

function decodeTeamActivityCursor(value: string, ctx: z.RefinementCtx) {
  try {
    const decoded: unknown = JSON.parse(
      Buffer.from(value, "base64url").toString("utf-8")
    );

    const cursor = teamActivityCursorSchema.safeParse(decoded);

    if (cursor.success) {
      return cursor.data;
    }
  } catch {
    // Malformed base64/JSON is reported as the same validation issue below.
  }

  ctx.addIssue({ code: "custom", message: "Invalid cursor" });

  return z.NEVER;
}

export const teamActivityQuerySchema = z.object({
  teamId: z
    .uuid()
    .optional()
    .describe("Only this team's events; a team that is gone still has its log"),
  cursor: z
    .string()
    .max(512)
    .transform(decodeTeamActivityCursor)
    .optional()
    .describe("Opaque nextCursor from the previous page, for older events"),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(TEAM_ACTIVITY_PAGE_MAX)
    .default(TEAM_ACTIVITY_PAGE_DEFAULT),
});

export class TeamActivityQueryDto extends createZodDto(
  teamActivityQuerySchema
) {}

export type TeamActivityQuery = z.infer<typeof teamActivityQuerySchema>;

const teamActivityResponseSchema = z.object({
  data: z.array(
    z.object({
      id: z.uuid(),
      occurredAt: isoDateTimeSchema,
      /** Null when the change was made by the system (an accepted invitation). */
      actor: z.object({ id: z.uuid(), name: z.string() }).nullable(),
      details: teamActivityDetailsSchema,
    })
  ),
  nextCursor: z.string().nullable(),
});

export class TeamActivityResponseDto extends createZodDto(
  teamActivityResponseSchema
) {}

export type TeamActivityResponseInput = z.input<
  typeof teamActivityResponseSchema
>;
