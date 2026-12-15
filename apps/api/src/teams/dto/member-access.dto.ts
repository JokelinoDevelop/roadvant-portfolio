import { CUSTOMER_ACCESS_LEVELS } from "@roadvant/shared/teams";
import { createZodDto } from "nestjs-zod";
import { z } from "zod";

export const setMemberAccessSchema = z.strictObject({
  access: z.enum(CUSTOMER_ACCESS_LEVELS),
});

export class SetMemberAccessDto extends createZodDto(setMemberAccessSchema) {}

export type SetMemberAccessInput = z.infer<typeof setMemberAccessSchema>;

const memberAccessResponseSchema = z.object({
  userId: z.uuid(),
  access: z.enum(CUSTOMER_ACCESS_LEVELS),
});

export class MemberAccessResponseDto extends createZodDto(
  memberAccessResponseSchema
) {}

export type MemberAccessResponseInput = z.input<
  typeof memberAccessResponseSchema
>;
