import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import { ORGANIZATION_ROLES } from "@/auth/organization.permissions";
import { isoDateTimeSchema } from "@/common/schemas/date.schema";

export const removeMemberResponseSchema = z.object({
  createdAt: isoDateTimeSchema,
  id: z.uuid(),
  organizationId: z.uuid(),
  role: z.enum(ORGANIZATION_ROLES),
  user: z
    .object({
      email: z.email(),
      id: z.uuid(),
      image: z.string().nullable(),
      name: z.string(),
    })
    .nullable(),
  userId: z.uuid(),
});

export class RemoveMemberResponseDto extends createZodDto(
  removeMemberResponseSchema
) {}

export type IRemoveMemberResponse = z.infer<typeof removeMemberResponseSchema>;

/**
 * What the handler returns — the pre-serialization side of the response schema
 * (dates still `Date`).
 */
export type IRemoveMemberResponseInput = z.input<
  typeof removeMemberResponseSchema
>;
