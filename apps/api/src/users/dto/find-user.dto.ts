import { createZodDto } from "nestjs-zod";
import type { z } from "zod";

import { userListItemSchema } from "../user.schema";

/** `GET /users/:id` answers with the same contract as one directory row. */
export class FindUserResponseDto extends createZodDto(userListItemSchema) {}

/**
 * What the handler returns: the pre-serialization side of the response schema
 * (dates still `Date`).
 */
export type IFindUserResponseInput = z.input<typeof userListItemSchema>;
