import { createZodDto } from "nestjs-zod";
import { z } from "zod";

import type { GlobalRole } from "@/auth/global.permissions";

export const createUserSchema = z.object({
  email: z.email(),
  name: z.string().nonempty(),
  role: z.enum(["user", "admin"] satisfies GlobalRole[]),
});

export class CreateUserDto extends createZodDto(createUserSchema) {}

export type ICreateUser = z.infer<typeof createUserSchema>;
