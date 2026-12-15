import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import type { GlobalRole } from "@/auth/global.permissions";

export const updateUserSchema = z.object({
  email: z.email(),
  name: z.string().nonempty(),
  role: z.enum(["user", "admin"] satisfies GlobalRole[]),
});

export class UpdateUserDto extends createZodDto(updateUserSchema) {}

export type IUpdateUser = z.infer<typeof updateUserSchema>;
